import mongoose from 'mongoose';
import { NoteModel, ReviewModel, TransactionModel, UserModel, PUBLIC_USER_FIELDS } from '../models';
import { ApiError } from '../utils/ApiError';

const oid = (id: string) => new mongoose.Types.ObjectId(id);

async function noteStats(userId: string, statuses: string[] = ['published', 'private']) {
  const [row] = await NoteModel.aggregate<{ notes: number; downloads: number; chocolates: number }>([
    { $match: { uploadedBy: oid(userId), status: { $in: statuses } } },
    { $group: { _id: null, notes: { $sum: 1 }, downloads: { $sum: '$downloadCount' }, chocolates: { $sum: '$chocolateCount' } } },
  ]);
  return row ?? { notes: 0, downloads: 0, chocolates: 0 };
}

async function supportStats(userId: string) {
  const [received, sent] = await Promise.all([
    TransactionModel.aggregate<{ count: number; supporters: unknown[] }>([
      { $match: { creatorId: oid(userId), paymentStatus: 'SUCCESS' } },
      { $group: { _id: null, count: { $sum: 1 }, supporters: { $addToSet: '$supporterId' } } },
    ]),
    TransactionModel.aggregate<{ count: number; chocolates: number; amount: number }>([
      { $match: { supporterId: oid(userId), paymentStatus: 'SUCCESS' } },
      { $group: { _id: null, count: { $sum: 1 }, chocolates: { $sum: '$chocolateQuantity' }, amount: { $sum: '$amount' } } },
    ]),
  ]);
  return {
    successfulSupports: received[0]?.count ?? 0,
    uniqueSupporters: received[0]?.supporters.length ?? 0,
    chocolatesSent: sent[0]?.chocolates ?? 0,
    amountSent: sent[0]?.amount ?? 0,
    supportsSent: sent[0]?.count ?? 0,
  };
}

/** Last N months of SUCCESS earnings, zero-filled so charts have no gaps. */
async function monthlyEarnings(userId: string, months = 12) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCMonth(start.getUTCMonth() - (months - 1));

  const rows = await TransactionModel.aggregate<{ _id: { y: number; m: number }; amount: number; chocolates: number; count: number }>([
    { $match: { creatorId: oid(userId), paymentStatus: 'SUCCESS', completedAt: { $gte: start } } },
    {
      $group: {
        _id: { y: { $year: '$completedAt' }, m: { $month: '$completedAt' } },
        amount: { $sum: '$amount' },
        chocolates: { $sum: '$chocolateQuantity' },
        count: { $sum: 1 },
      },
    },
  ]);
  const byKey = new Map(rows.map((r) => [`${r._id.y}-${r._id.m}`, r]));
  const out: { month: string; label: string; amount: number; chocolates: number; supports: number }[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(start);
    d.setUTCMonth(start.getUTCMonth() + i);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const r = byKey.get(`${y}-${m}`);
    out.push({
      month: `${y}-${String(m).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      amount: r?.amount ?? 0,
      chocolates: r?.chocolates ?? 0,
      supports: r?.count ?? 0,
    });
  }
  return out;
}

async function recentSupporters(userId: string, limit = 5) {
  return TransactionModel.find({ creatorId: userId, paymentStatus: 'SUCCESS' })
    .sort({ completedAt: -1 })
    .limit(limit)
    .select('transactionId supporterName supporterId noteTitle noteId chocolateQuantity amount message completedAt createdAt')
    .populate({ path: 'supporterId', select: 'name profileImage designation' })
    .lean();
}

export type ActivityItem = {
  id: string;
  type: 'upload' | 'support_received' | 'support_sent' | 'payment_failed' | 'review_received';
  title: string;
  description: string;
  date: Date;
  link?: string;
  amount?: number;
  chocolates?: number;
};

async function activity(userId: string, limit = 12): Promise<ActivityItem[]> {
  const myNoteIds = await NoteModel.find({ uploadedBy: userId, status: { $ne: 'deleted' } }).distinct('_id');
  const [uploads, received, sent, reviews] = await Promise.all([
    NoteModel.find({ uploadedBy: userId, status: { $ne: 'deleted' } }).sort({ createdAt: -1 }).limit(limit).select('title subject createdAt').lean(),
    TransactionModel.find({ creatorId: userId, paymentStatus: 'SUCCESS' }).sort({ completedAt: -1 }).limit(limit).lean(),
    TransactionModel.find({ supporterId: userId, paymentStatus: { $in: ['SUCCESS', 'FAILED'] } }).sort({ updatedAt: -1 }).limit(limit).lean(),
    ReviewModel.find({ noteId: { $in: myNoteIds } })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .populate<{ userId: { name: string } | null }>({ path: 'userId', select: 'name' })
      .populate<{ noteId: { title: string } | null }>({ path: 'noteId', select: 'title' })
      .lean(),
  ]);

  const items: ActivityItem[] = [
    ...reviews.map((r) => ({
      id: `v-${r._id}`,
      type: 'review_received' as const,
      title: `${r.userId?.name ?? 'Someone'} rated your note ${r.rating}★`,
      description: r.comment ? `"${r.comment}" · ${r.noteId?.title ?? ''}` : (r.noteId?.title ?? ''),
      date: r.updatedAt,
      link: r.noteId ? `/notes/${(r.noteId as unknown as { _id: unknown })._id}#reviews` : undefined,
    })),
    ...uploads.map((n) => ({
      id: `u-${n._id}`,
      type: 'upload' as const,
      title: 'You uploaded a note',
      description: `${n.title} · ${n.subject}`,
      date: n.createdAt,
      link: `/notes/${n._id}`,
    })),
    ...received.map((t) => ({
      id: `r-${t._id}`,
      type: 'support_received' as const,
      title: `${t.supporterName} sent you ${t.chocolateQuantity} chocolate${t.chocolateQuantity > 1 ? 's' : ''}`,
      description: t.message ? `"${t.message}" · ${t.noteTitle}` : t.noteTitle,
      date: t.completedAt ?? t.createdAt,
      link: `/notes/${t.noteId}`,
      amount: t.amount,
      chocolates: t.chocolateQuantity,
    })),
    ...sent.map((t) => ({
      id: `s-${t._id}`,
      type: t.paymentStatus === 'SUCCESS' ? ('support_sent' as const) : ('payment_failed' as const),
      title:
        t.paymentStatus === 'SUCCESS'
          ? `You supported ${t.creatorName} with ${t.chocolateQuantity} chocolate${t.chocolateQuantity > 1 ? 's' : ''}`
          : `Payment to ${t.creatorName} failed`,
      description: t.noteTitle,
      date: t.completedAt ?? t.updatedAt ?? t.createdAt,
      link: `/notes/${t.noteId}`,
      amount: t.amount,
      chocolates: t.chocolateQuantity,
    })),
  ];
  return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, limit);
}

export const dashboardService = {
  async overview(userId: string) {
    const user = await UserModel.findById(userId).select('chocolateBalance totalEarnings name designation').lean();
    if (!user) throw ApiError.notFound('User not found');
    const [notes, support, recent] = await Promise.all([noteStats(userId), supportStats(userId), activity(userId, 6)]);
    return {
      stats: {
        totalNotes: notes.notes,
        totalDownloads: notes.downloads,
        chocolatesReceived: user.chocolateBalance,
        totalEarnings: user.totalEarnings,
        ...support,
      },
      recentActivity: recent,
    };
  },

  async earnings(userId: string) {
    const user = await UserModel.findById(userId).select('chocolateBalance totalEarnings').lean();
    if (!user) throw ApiError.notFound('User not found');
    const [support, monthly, supporters] = await Promise.all([supportStats(userId), monthlyEarnings(userId), recentSupporters(userId, 6)]);
    return {
      totals: {
        chocolatesReceived: user.chocolateBalance,
        totalEarnings: user.totalEarnings,
        successfulSupports: support.successfulSupports,
        uniqueSupporters: support.uniqueSupporters,
      },
      monthly,
      recentSupporters: supporters,
      simulated: true,
    };
  },

  activity,

  /** Public creator profile. Email and exact earnings are private. */
  async creatorProfile(creatorId: string) {
    const creator = await UserModel.findOne({ _id: creatorId, isEmailVerified: true }).select(PUBLIC_USER_FIELDS).lean();
    if (!creator) throw ApiError.notFound('Creator not found');
    const [notes, support] = await Promise.all([noteStats(creatorId, ['published']), supportStats(creatorId)]);
    return {
      creator,
      stats: {
        totalNotes: notes.notes,
        totalDownloads: notes.downloads,
        chocolatesReceived: creator.chocolateBalance,
        supporters: support.uniqueSupporters,
      },
    };
  },

  async creatorEarnings(creatorId: string, viewerId?: string) {
    const isSelf = viewerId === creatorId;
    const creator = await UserModel.findOne({ _id: creatorId, isEmailVerified: true }).select('chocolateBalance totalEarnings name').lean();
    if (!creator) throw ApiError.notFound('Creator not found');
    const [support, supporters] = await Promise.all([supportStats(creatorId), recentSupporters(creatorId, 5)]);
    return {
      chocolatesReceived: creator.chocolateBalance,
      successfulSupports: support.successfulSupports,
      uniqueSupporters: support.uniqueSupporters,
      // Exact rupee totals and monthly breakdown are only visible to the creator themself.
      totalEarnings: isSelf ? creator.totalEarnings : undefined,
      monthly: isSelf ? await monthlyEarnings(creatorId) : undefined,
      recentSupporters: supporters.map((s) => ({
        _id: s._id,
        supporterName: s.supporterName,
        supporter: s.supporterId,
        noteTitle: s.noteTitle,
        noteId: s.noteId,
        chocolateQuantity: s.chocolateQuantity,
        message: s.message,
        completedAt: s.completedAt,
      })),
      simulated: true,
    };
  },

  async communityStats() {
    const [users, students, teachers, notes, chocolates, departments] = await Promise.all([
      UserModel.countDocuments({ isEmailVerified: true }),
      UserModel.countDocuments({ isEmailVerified: true, designation: 'student' }),
      UserModel.countDocuments({ isEmailVerified: true, designation: 'teacher' }),
      NoteModel.countDocuments({ status: 'published' }),
      TransactionModel.aggregate<{ total: number }>([
        { $match: { paymentStatus: 'SUCCESS' } },
        { $group: { _id: null, total: { $sum: '$chocolateQuantity' } } },
      ]),
      NoteModel.distinct('department', { status: 'published' }),
    ]);
    const downloads = await NoteModel.aggregate<{ total: number }>([
      { $match: { status: 'published' } },
      { $group: { _id: null, total: { $sum: '$downloadCount' } } },
    ]);
    return {
      members: users,
      students,
      teachers,
      notes,
      downloads: downloads[0]?.total ?? 0,
      chocolates: chocolates[0]?.total ?? 0,
      departments: departments.length,
    };
  },
};

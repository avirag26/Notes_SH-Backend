/** Checks the SMTP settings in .env by logging in (no email is sent). Run: npm run verify:smtp */
import { verifyEmailTransport } from '../services/email.service';

verifyEmailTransport().then(() => process.exit(0));

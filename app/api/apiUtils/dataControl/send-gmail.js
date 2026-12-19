/**
 * Email sending helper (name kept as send-gmail.js so existing imports keep working).
 *
 * What it does: sends one email through the SMTP mail account set in the .env file.
 * Nothing secret is stored here. Add these lines to .env, then restart the app:
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=465
 *   SMTP_SECURE=true          (true for port 465, false for 587)
 *   SMTP_USER=your-mail-account
 *   SMTP_PASS=your-mail-password-or-app-password
 *   MAIL_FROM_NAME=Guardian    (optional, shown as the sender name)
 *   MAIL_FROM_ADDRESS=alerts@yourdomain.com   (optional, defaults to SMTP_USER)
 */

import nodemailer from 'nodemailer';

const requiredSettings = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'];

// Finds which required mail settings are missing from .env, so the error can say exactly what to add.
function findMissingMailSettings() {
    return requiredSettings.filter((settingName) => !process.env[settingName]);
}

// Builds the mail connection from .env values only.
function createMailTransport() {
    const portNumber = Number(process.env.SMTP_PORT);
    const isSecure = process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE === 'true'
        : portNumber === 465;

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: portNumber,
        secure: isSecure,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
}

/**
 * Send one email.
 * @returns {Promise<{status:'success'|'error', message:string, data:object|null}>}
 */
export async function mosySendEmail(email, subject, message) {
    const missingSettings = findMissingMailSettings();
    if (missingSettings.length > 0) {
        return {
            status: 'error',
            message: `Email is not set up. Add ${missingSettings.join(', ')} to the .env file and restart the app.`,
            data: null,
        };
    }

    try {
        const senderName = process.env.MAIL_FROM_NAME || 'Guardian';
        const senderAddress = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER;

        const sendInfo = await createMailTransport().sendMail({
            from: `"${senderName}" <${senderAddress}>`,
            to: email,
            subject,
            text: message,
            html: `<p>${message.replace(/\n/g, '<br/>')}</p>`,
        });

        return {
            status: 'success',
            message: 'Email sent successfully',
            data: { recipient: email, messageId: sendInfo.messageId, timestamp: new Date().toISOString() },
        };
    } catch (err) {
        console.error(`[EMAIL ERROR] ${err.message}`);
        return {
            status: 'error',
            message: 'Failed to send email. Check the mail settings in .env (host, port, user, password).',
            data: null,
        };
    }
}

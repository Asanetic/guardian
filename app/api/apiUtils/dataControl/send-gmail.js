/**
 * Email sending helper (name kept as send-gmail.js so existing imports keep working).
 *
 * What it does: sends one email through the company Gmail account, using the same
 * .env names as the Flourish POS app. Nothing secret is stored in this file.
 * Add these lines to .env, then restart the app:
 *   GMAIL_USER="asanetic.enterprises@gmail.com"
 *   GMAIL_APP_PASSWORD="the Gmail app password"
 *   MAIL_FROM_NAME="Guardian"      (optional, shown as the sender name)
 */

import nodemailer from 'nodemailer';

const requiredSettings = ['GMAIL_USER', 'GMAIL_APP_PASSWORD'];

// Finds which required mail settings are missing from .env, so the error can say exactly what to add.
function findMissingMailSettings() {
    return requiredSettings.filter((settingName) => !process.env[settingName]);
}

// Builds the Gmail connection from .env values only.
function createMailTransport() {
    return nodemailer.createTransport({
        service: 'gmail',
        auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });
}

/**
 * Send one email.
 * @returns {Promise<{status:'success'|'error', message:string, data:object|null}>}
 */
export async function mosySendEmail(email, subject, message) {
    const missingSettings = findMissingMailSettings();
    if (missingSettings.length > 0) {
        console.error(`[EMAIL ERROR] Missing .env settings: ${missingSettings.join(', ')}`);
        return {
            status: 'error',
            message: `Email is not set up. Add ${missingSettings.join(', ')} to the .env file and restart the app.`,
            data: null,
        };
    }

    try {
        const senderName = process.env.MAIL_FROM_NAME || 'Guardian';
        const senderAddress = process.env.GMAIL_USER;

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
        console.error(`[EMAIL ERROR] ${err.code || ''} ${err.responseCode || ''} ${err.message}`.replace(/\s+/g, ' '));
        return {
            status: 'error',
            message: 'Failed to send email. Check GMAIL_USER and GMAIL_APP_PASSWORD in .env.',
            data: null,
        };
    }
}

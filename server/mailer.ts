import nodemailer from "nodemailer";

export type OtpPurpose = "register" | "login" | "reset" | "password_change";

export interface SendCodeEmailParams {
  to: string;
  code: string;
  purpose: OtpPurpose;
  displayName?: string;
}

export interface SendCodeEmailResult {
  deliveryMode: "resend" | "smtp";
}

export class EmailNotConfiguredError extends Error {
  readonly code = "EMAIL_NOT_CONFIGURED";
  constructor(message: string) {
    super(message);
    this.name = "EmailNotConfiguredError";
  }
}

function inferSmtpSettings(smtpUser: string): {
  host: string;
  port: number;
  secure: boolean;
} | null {
  const domain = smtpUser.split("@")[1]?.toLowerCase() ?? "";
  if (
    domain === "yandex.ru" ||
    domain === "ya.ru" ||
    domain === "yandex.com" ||
    domain === "yandex.by" ||
    domain === "yandex.kz"
  ) {
    return { host: "smtp.yandex.ru", port: 465, secure: true };
  }
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return { host: "smtp.gmail.com", port: 465, secure: true };
  }
  if (
    domain === "mail.ru" ||
    domain === "bk.ru" ||
    domain === "inbox.ru" ||
    domain === "list.ru"
  ) {
    return { host: "smtp.mail.ru", port: 465, secure: true };
  }
  return null;
}

function resolveSmtpConfig(): {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
} | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) return null;

  const explicitHost = process.env.SMTP_HOST?.trim();
  if (explicitHost) {
    const port = Number(process.env.SMTP_PORT) || 465;
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : port === 465;
    return { host: explicitHost, port, secure, user, pass };
  }

  const inferred = inferSmtpSettings(user);
  if (!inferred) return null;

  return {
    host: process.env.SMTP_HOST?.trim() || inferred.host,
    port: Number(process.env.SMTP_PORT) || inferred.port,
    secure:
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : inferred.secure,
    user,
    pass,
  };
}

export function getEmailDeliveryStatus(): {
  configured: boolean;
  mode: "resend" | "smtp" | "unconfigured";
} {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, mode: "resend" };
  }
  if (resolveSmtpConfig()) {
    return { configured: true, mode: "smtp" };
  }
  return { configured: false, mode: "unconfigured" };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildEmailCopy(params: SendCodeEmailParams): {
  subject: string;
  heading: string;
  lead: string;
  text: string;
  html: string;
} {
  const safeName = params.displayName?.trim()
    ? `, ${escapeHtml(params.displayName.trim())}`
    : "";

  const copyByPurpose: Record<
    OtpPurpose,
    { subject: string; heading: string; lead: string }
  > = {
    register: {
      subject: `Код подтверждения регистрации: ${params.code} — Падел Универсал`,
      heading: "Подтверждение электронной почты",
      lead: `Здравствуйте${safeName}! Введите этот 6-значный код, чтобы завершить регистрацию в личном кабинете Падел Универсал:`,
    },
    login: {
      subject: `Код для входа в аккаунт: ${params.code} — Падел Универсал`,
      heading: "Одноразовый код входа",
      lead: `Здравствуйте${safeName}! Используйте этот 6-значный код для входа в Падел Универсал:`,
    },
    reset: {
      subject: `Код восстановления доступа: ${params.code} — Падел Универсал`,
      heading: "Восстановление пароля",
      lead: `Здравствуйте${safeName}! Мы получили запрос на сброс пароля. Введите этот 6-значный код и задайте новый пароль:`,
    },
    password_change: {
      subject: `Код смены пароля: ${params.code} — Падел Универсал`,
      heading: "Подтверждение смены пароля",
      lead: `Здравствуйте${safeName}! Введите этот 6-значный код в личном кабинете для подтверждения нового пароля:`,
    },
  };

  const copy = copyByPurpose[params.purpose];
  const spacedCode = params.code.split("").join(" ");

  const text = [
    "Падел Универсал",
    "",
    copy.heading,
    copy.lead.replace(/<[^>]+>/g, ""),
    "",
    `Код: ${params.code}`,
    "",
    "Код действует 10 минут и может быть использован только один раз.",
    "Если вы не запрашивали это письмо, просто проигнорируйте его.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="ru">
  <body style="margin:0;padding:24px;background-color:#070b14;font-family:'Source Sans 3',Arial,sans-serif;color:#f9fafb;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#121a2e;border:1px solid #2a3650;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px 20px;border-bottom:1px solid #2a3650;">
          <div style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;">
            Падел Универсал
          </div>
          <div style="margin-top:4px;font-size:13px;color:#89d95b;">
            Личный кабинет и AI-консультант
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#ffffff;">
            ${copy.heading}
          </h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#d1d5db;">
            ${copy.lead}
          </p>
          <div style="margin:0 0 24px;padding:18px 20px;background-color:#070b14;border:1px solid #2a3650;border-radius:12px;text-align:center;">
            <span style="font-family:'JetBrains Mono',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#ffffff;">
              ${spacedCode}
            </span>
          </div>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#9ca3af;">
            Код действует 10 минут. Никому не сообщайте этот код.
          </p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#9ca3af;">
            Если вы не отправляли этот запрос, просто проигнорируйте письмо.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: copy.subject,
    heading: copy.heading,
    lead: copy.lead,
    text,
    html,
  };
}

export async function sendVerificationCodeEmail(
  params: SendCodeEmailParams,
): Promise<SendCodeEmailResult> {
  const emailContent = buildEmailCopy(params);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from =
      process.env.EMAIL_FROM?.trim() ||
      process.env.SMTP_FROM?.trim() ||
      "Падел Универсал <onboarding@resend.dev>";

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Ошибка отправки письма через Resend (${response.status}): ${detail || response.statusText}`,
      );
    }

    return { deliveryMode: "resend" };
  }

  const smtp = resolveSmtpConfig();
  if (smtp) {
    const from =
      process.env.SMTP_FROM?.trim() ||
      process.env.EMAIL_FROM?.trim() ||
      `Падел Универсал <${smtp.user}>`;

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });

    return { deliveryMode: "smtp" };
  }

  throw new EmailNotConfiguredError(
    "Почтовый транспорт не настроен. Чтобы письма с 6-значным кодом приходили прямо на почту, добавьте в Settings → Secrets: SMTP_USER и SMTP_PASS (пароль приложения Яндекс/Gmail/Mail.ru, либо свой SMTP_HOST) или RESEND_API_KEY.",
  );
}

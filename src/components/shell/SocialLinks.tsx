import type { Dict } from '@/lib/i18n';
import { config } from '@/lib/config';
import { EmailButton } from './EmailButton';

/**
 * Where to find the project, as brand-coloured buttons at the foot of the menu.
 *
 * Only the channels that are actually configured appear: a button that opens
 * `https://discord.gg/` with nothing after it is worse than no button, so each
 * one is skipped until its URL is set.
 */
/** Организация команды. Адрес постоянный, в переменные его выносить незачем. */
const SCHOOL_URL = 'https://itbil.kz/celestial';

export function SocialLinks({ t }: { t: Dict }) {
  const links = [
    { key: 'instagram', href: config.links.instagram, label: 'Instagram', className: 'bg-gradient-to-br from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white', icon: INSTAGRAM },
    { key: 'youtube', href: config.links.youtube, label: 'YouTube', className: 'bg-[#ff0000] text-white', icon: YOUTUBE },
    { key: 'telegram', href: config.links.telegram, label: 'Telegram', className: 'bg-[#2aabee] text-white', icon: TELEGRAM },
    { key: 'discord', href: config.links.discord, label: 'Discord', className: 'bg-[#5865f2] text-white', icon: DISCORD },
    { key: 'whatsapp', href: config.links.whatsapp, label: 'WhatsApp', className: 'bg-[#25d366] text-white', icon: WHATSAPP },
    { key: 'school', href: SCHOOL_URL, label: 'Burabay IT Bil', className: 'overflow-hidden ring-1 ring-hairline', image: '/itbil.png' },
  ].filter((link) => link.href);

  if (links.length === 0 && !config.links.email) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 pb-1" aria-label={t.nav.primary}>
      {links.map((link) => (
        <a
          key={link.key}
          href={link.href}
          target={link.href.startsWith('mailto:') ? undefined : '_blank'}
          rel="noreferrer noopener"
          aria-label={link.label}
          title={link.label}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-80 ${link.className}`}
        >
          {'image' in link && link.image ? (
            <img src={link.image} width={36} height={36} alt="" className="h-full w-full object-cover" />
          ) : (
            <svg viewBox="0 0 24 24" width={17} height={17} aria-hidden fill="currentColor">
              <path d={'icon' in link ? link.icon : ''} />
            </svg>
          )}
        </a>
      ))}

      {/* The address is not a link here: see EmailButton. */}
      {config.links.email && (
        <EmailButton
          email={config.links.email}
          label="Email"
          className="bg-white text-[#ea4335]"
          icon={MAIL}
          labels={{
            title: t.footer.mailTitle,
            note: t.footer.mailNote,
            copy: t.footer.mailCopy,
            copied: t.footer.mailCopied,
            mailApp: t.footer.mailApp,
            gmail: t.footer.mailGmail,
            close: t.media.close,
          }}
        />
      )}
    </div>
  );
}

const TELEGRAM =
  'M21.9 4.3 18.6 20c-.2 1-.9 1.3-1.8.8l-4.8-3.6-2.3 2.2c-.3.3-.5.5-1 .5l.4-5 9-8.1c.4-.3-.1-.5-.6-.2L6.3 12.6 1.6 11c-1-.3-1-1 .2-1.5l18.7-7.2c.8-.3 1.6.2 1.4 2z';
const DISCORD =
  'M19.3 5.3A16.8 16.8 0 0 0 15.1 4l-.2.4a12 12 0 0 1 3.7 1.9 15.5 15.5 0 0 0-13.2 0A12 12 0 0 1 9.1 4.4L8.9 4a16.9 16.9 0 0 0-4.2 1.3C2.1 9.2 1.4 13 1.8 16.7A17 17 0 0 0 7 19.3l1-1.5c-.8-.3-1.5-.6-2.1-1l.5-.4a12 12 0 0 0 11.2 0l.5.4c-.7.4-1.4.8-2.2 1l1 1.5a17 17 0 0 0 5.2-2.6c.5-4.3-.7-8.1-2.8-11.4ZM8.3 14.5c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm7.4 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z';
const MAIL =
  'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4.4-8 5-8-5V6l8 5 8-5v2.4Z';
const WHATSAPP =
  'M12 2a10 10 0 0 0-8.6 15L2 22l5.1-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.4-.5.2-.4v-.4l-.7-1.7c-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s1 2.5 1.1 2.7c.1.2 1.9 3 4.7 4.1 1.9.8 2.4.6 2.8.6.5 0 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.2l-.5-.2Z';
const INSTAGRAM =
  'M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c0 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2 0-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c0-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4 1.3-.1 1.7-.1 4.8-.1Zm0 3.3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 10.7a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4Zm6.8-10.9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z';
const YOUTUBE =
  'M21.6 7.2s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16 4.1 12 4.1 12 4.1s-4 0-6.8.2c-.4 0-1.2 0-2 .9-.6.6-.8 2-.8 2S2.2 8.8 2.2 10.5v1.6c0 1.6.2 3.3.2 3.3s.2 1.4.8 2c.8.8 1.8.8 2.2.9 1.6.2 6.6.2 6.6.2s4 0 6.8-.2c.4 0 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.3v-1.6c0-1.7-.2-3.3-.2-3.3ZM10 14.6V8.9l5.2 2.9-5.2 2.8Z';

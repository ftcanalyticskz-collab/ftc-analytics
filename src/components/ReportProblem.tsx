'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';

/**
 * «Сообщить о проблеме» на странице команды.
 *
 * Логотип, ссылку на соцсеть и название команда может поправить только сама:
 * мы берём их из открытых источников и не придумываем. Раньше об этом нигде
 * не было сказано, и команда, увидев у себя чужую картинку или пустое место,
 * не знала, к кому идти.
 *
 * Здесь не форма, а два адреса. Форма потребовала бы хранилища, модерации и
 * защиты от спама ради сообщений, которых будет несколько в сезон, -- и
 * главное, подтвердить, что пишет именно эта команда, может только живой
 * человек на той стороне.
 */
export function ReportProblem({
  teamNumber,
  label,
  title,
  body,
  instagram,
  email,
  addLogoLabel,
  addLogoBody,
  addLogoChoose,
  addLogoSend,
  addLogoSending,
  addLogoSent,
  addLogoFailed,
  missingLogo = false,
}: {
  teamNumber: number;
  label: string;
  title: string;
  body: string;
  instagram: string;
  email: string;
  addLogoLabel?: string;
  addLogoBody?: string;
  addLogoChoose?: string;
  addLogoSend?: string;
  addLogoSending?: string;
  addLogoSent?: string;
  addLogoFailed?: string;
  /**
   * У команды нет логотипа ни у FIRST, ни у нас.
   *
   * Тогда рядом встаёт вторая кнопка, которая открывает это же окно. Своего
   * окна ей не нужно: ответ один и тот же -- написать с аккаунта команды, --
   * а два состояния на одну модалку развели бы их показания.
   */
  missingLogo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  /**
   * Настоящая кнопка загрузки -- только админу, и страница сама это не знает:
   * раньше `isAdmin` читался из куки на сервере, и это держало всю страницу
   * команды без кэша (`force-dynamic`) ради одной кнопки, которую видит один
   * человек. Та же история, что у звезды (`FollowButton`) -- состояние,
   * которое касается одного визитёра, спрашивается у `/api/admin` самим
   * компонентом, а не вычисляется на сервере для каждого показа профиля.
   */
  const [canUpload, setCanUpload] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { admin?: boolean } | null) => {
        if (!cancelled && data?.admin) setCanUpload(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function sendLogo() {
    if (!file) return;
    setState('sending');

    const form = new FormData();
    form.set('team', String(teamNumber));
    form.set('file', file);

    const response = await fetch('/api/logo-submission', { method: 'POST', body: form }).catch(() => null);

    if (response?.ok) {
      setState('sent');
      setFile(null);
    } else {
      setState('failed');
    }
  }

  return (
    <>
      {missingLogo && addLogoLabel && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-9 rounded-lg border border-crimson/45 px-3 text-[12.5px] font-bold uppercase tracking-[0.08em] text-crimsonText transition hover:border-crimson hover:bg-crimson/10"
        >
          {addLogoLabel}
        </button>
      )}

      {/* Рядом с Follow, но заметно слабее по весу -- действие редкое. Иконка
          вместо голого пунктира: дотнутое подчёркивание читалось то как
          плейсхолдер, то как недоступный текст, а не как кнопка. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-semibold text-dim transition hover:text-crimsonText"
      >
        <svg aria-hidden viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <circle cx={12} cy={12} r={9} />
          <path d="M12 8v5" />
          <path d="M12 16h.01" />
        </svg>
        {label}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={title} size="md">
        <div className="space-y-3 px-1 py-1">
          {/* Чего именно не хватает -- первой строкой: команда, пришедшая
              сюда за логотипом, не должна выяснять требования перепиской. */}
          {missingLogo && addLogoBody && (
            <div className="space-y-2 rounded-xl border border-crimson/35 bg-crimson/10 px-3 py-2">
              <p className="text-[13.5px] leading-relaxed text-crimsonText">{addLogoBody}</p>

              {canUpload && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer rounded-lg border border-hairline bg-panel2/50 px-2.5 py-1.5 text-[12.5px] font-semibold text-ink transition hover:border-crimson/50">
                      {file ? file.name : addLogoChoose}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                        className="hidden"
                        onChange={(event) => {
                          setFile(event.target.files?.[0] ?? null);
                          setState('idle');
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={sendLogo}
                      disabled={!file || state === 'sending'}
                      className="rounded-lg border border-crimson/50 bg-crimson/15 px-3 py-1.5 text-[12.5px] font-bold uppercase tracking-[0.06em] text-crimsonText transition hover:bg-crimson/25 disabled:opacity-40"
                    >
                      {state === 'sending' ? addLogoSending : addLogoSend}
                    </button>
                  </div>

                  {state === 'sent' && <p className="text-[12.5px] font-semibold text-emerald">{addLogoSent}</p>}
                  {state === 'failed' && <p className="text-[12.5px] font-semibold text-magma">{addLogoFailed}</p>}
                </>
              )}
            </div>
          )}

          <p className="text-[13.5px] leading-relaxed text-muted">{body}</p>

          <div className="flex flex-col gap-2">
            {instagram && (
              <a
                href={instagram}
                target="_blank"
                rel="noreferrer noopener"
                className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-panel2/50 px-3 py-2.5 text-[13.5px] transition hover:border-crimson/50"
              >
                <span className="font-semibold text-ink">Instagram</span>
                <span className="truncate text-dim">{instagram.replace(/^https?:\/\/(www\.)?/, '')}</span>
              </a>
            )}

            {email && (
              <a
                href={`mailto:${email}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-panel2/50 px-3 py-2.5 text-[13.5px] transition hover:border-crimson/50"
              >
                <span className="font-semibold text-ink">E-mail</span>
                <span className="truncate text-dim">{email}</span>
              </a>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}

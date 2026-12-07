/**
 * New Form Dialog
 *
 * Step 1: pick blank or a template. Step 2: name + how visitors answer, with the `/f/` link shown live.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { ChatCircle, ListBullets } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactElement, useEffect, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { AdminDialog, DialogFooter, SpineChip } from '@/admin/components';
import { FORMS_KEY } from '@/admin/hooks';
import { catalog, createForm } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { useGoTo } from '@/admin/lib/router';
import type { CatalogTemplate } from '@/routes/admin/types';
import { BLANK, TemplatePicker, templateSpine } from './template-picker';

/**
 * New Form Dialog Props
 */
export interface NewFormDialogProps {
  /**
   * Template already picked (skips step 1), or null.
   */
  initialTemplate: string | null;

  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Slug preview from a title (the server makes the final one). */
export function previewSlug(title: string): string {
  return (
    title
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'form'
  );
}

/** Step 2's side panel: the questions the form will start with (or "Blank form"). */
function TemplateOutline({ template }: { template: CatalogTemplate | undefined }): ReactElement {
  const spine = template ? templateSpine(template) : [];
  return (
    <aside className="emf-admin-newform__outline" aria-label={t('template.startsWith')}>
      <p className="emf-admin-label">{t('template.startsWith')}</p>
      {spine.length ? (
        <ol className="emf-admin-newform__list">
          {spine.slice(0, 8).map((s) => (
            <li key={s.id}>
              <SpineChip label={s.number} />
              <span>{s.label}</span>
            </li>
          ))}
          {spine.length > 8 ? (
            <li className="emf-admin-muted">{t('template.more', { count: spine.length - 8 })}</li>
          ) : null}
        </ol>
      ) : (
        <p className="emf-admin-muted">{t('template.blank.desc')}</p>
      )}
    </aside>
  );
}

/** Renders the two-step dialog. */
export function NewFormDialog({ initialTemplate, onClose }: NewFormDialogProps): ReactElement {
  const goTo = useGoTo();
  const qc = useQueryClient();
  const nameRef = useRef<HTMLInputElement>(null);
  const [template, setTemplate] = useState<string | null>(initialTemplate);
  const [title, setTitle] = useState<string | null>(null);
  const [mode, setMode] = useState<'classic' | 'conversational' | ''>('');
  const [touched, setTouched] = useState(false);
  const cat = useQuery({ queryKey: ['emforms', 'catalog'], queryFn: catalog, staleTime: 300_000 });
  const picked = cat.data?.templates.find((x) => x.id === template);
  // the name starts as the template's name (Typeform, Tally); blank forms start empty
  const name = title ?? picked?.label ?? '';
  const effectiveMode = mode || (picked?.definition.display.mode ?? 'classic');
  const create = useMutation({
    mutationFn: () =>
      createForm({ title: name.trim(), template: template === BLANK ? null : template, mode: effectiveMode }),
    onSuccess: async (out) => {
      await qc.invalidateQueries({ queryKey: FORMS_KEY });
      onClose();
      goTo('/edit', { form: out.id });
    },
  });
  /** Creates the form when the name is set; otherwise moves focus to the name. */
  const onSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    setTouched(true);
    if (name.trim()) create.mutate();
    else nameRef.current?.focus();
  };
  const nameError = touched && !name.trim() ? t('template.nameRequired') : null;
  // step 2 exists to type the name: focus it (text selected, Tally/Typeform) once the dialog has placed its own focus
  useEffect(() => {
    if (template === null) return;
    let left = 40;
    let id = 0;
    /** For a few frames, takes focus back when the dialog moves it to its own frame after the step change. */
    const step = (): void => {
      const el = nameRef.current;
      const active = document.activeElement;
      if (el && active !== el && (!active || active === document.body || active.getAttribute('role') === 'dialog')) {
        el.focus();
        el.select();
      }
      left -= 1;
      if (left > 0) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [template]);
  const busy = create.isPending;
  const step1 = template === null;
  return (
    <AdminDialog
      onOpenChange={(open) => !open && !busy && onClose()}
      size="xl"
      className="emf-admin-dialog--scroll emf-admin-newform"
      title={t('template.title')}
      description={step1 ? t('template.step1') : t('template.step2')}
      closeDisabled={busy}
      testId="emforms-new-form-dialog"
      footer={
        step1 ? (
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        ) : undefined
      }
    >
      {step1 ? (
        <TemplatePicker onPick={setTemplate} autoFocusSearch />
      ) : (
        <form className="emf-admin-newform__step2" onSubmit={onSubmit} noValidate data-testid="emforms-new-form-name">
          <div className="emf-admin-stack">
            <label className="emf-admin-field">
              <span className="emf-admin-label">{t('template.name')}</span>
              <input
                ref={nameRef}
                className="emf-admin-input"
                value={name}
                maxLength={200}
                aria-invalid={nameError ? true : undefined}
                aria-describedby="emf-new-name-help"
                onChange={(e) => setTitle(e.currentTarget.value)}
                data-testid="emforms-new-form-title"
              />
              <span id="emf-new-name-help" className={nameError ? 'emf-admin-error-text' : 'emf-admin-help'}>
                {nameError ?? t('template.name.help')}
              </span>
            </label>
            <fieldset className="emf-admin-fieldset">
              <legend className="emf-admin-label">{t('template.mode')}</legend>
              <div className="emf-admin-choice-cards">
                {(['classic', 'conversational'] as const).map((m) => {
                  const Icon = m === 'classic' ? ListBullets : ChatCircle;
                  return (
                    <label key={m} className="emf-admin-choice-card">
                      <input
                        type="radio"
                        name="emf-new-mode"
                        checked={effectiveMode === m}
                        onChange={() => setMode(m)}
                      />
                      <Icon size={20} aria-hidden="true" />
                      <span className="emf-admin-choice-card__text">
                        <span className="emf-admin-choice-card__title">{t(`common.mode.${m}`)}</span>
                        <span className="emf-admin-help">{t(`template.mode.${m}`)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {name.trim() ? (
              <p className="emf-admin-help">{t('template.link', { url: `/f/${previewSlug(name)}` })}</p>
            ) : null}
            {create.isError ? (
              <p className="emf-admin-error-text" role="alert">
                {create.error.message}
              </p>
            ) : null}
          </div>
          <TemplateOutline template={picked} />
          <DialogFooter
            start={
              initialTemplate === null ? (
                <Button variant="ghost" onClick={() => setTemplate(null)} disabled={busy}>
                  {t('template.back')}
                </Button>
              ) : undefined
            }
          >
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={busy} disabled={busy} data-testid="emforms-create-form">
              {busy ? t('template.creating') : t('template.create')}
            </Button>
          </DialogFooter>
        </form>
      )}
    </AdminDialog>
  );
}

export default NewFormDialog;

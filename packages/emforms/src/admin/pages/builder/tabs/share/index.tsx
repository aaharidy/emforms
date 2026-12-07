/**
 * Share Tab
 *
 * Link (with the `/f/[slug]` page check), Portable Text block steps, Astro `<Form>` snippet, hidden-field hint.
 */

/**
 * External Dependencies
 */
import { Banner, Button } from '@cloudflare/kumo';
import { ArrowSquareOut, Code, Cube, LinkSimple } from '@phosphor-icons/react';
import { type ReactElement, useId, useState } from 'react';

/**
 * Internal Dependencies
 */
import { SLUG_PATTERN } from '@emforms/schema/client';
import { FormPageCheck, useFormPageCheck } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { CopyButton } from './copy-button';

/** Renders the tab. */
export function ShareTab(): ReactElement {
  const { state, dispatch, readOnly, openPublish } = useBuilder();
  const slugId = useId();
  const [slug, setSlug] = useState(state.slug);
  const url = `${window.location.origin}/f/${state.slug}`;
  const astro = `---\nimport Form from 'emforms/astro/Form.astro';\n---\n<Form slug="${state.slug}" />`;
  const hidden = state.draft.fields.filter(
    (f) => f.type === 'core/hidden' && (f.settings as { source?: string }).source !== 'static',
  );
  const numbers = spineNumbers(state.draft.fields);
  const check = useFormPageCheck();
  const slugError = slug && !SLUG_PATTERN.test(slug) ? t('share.slug.help') : null;
  return (
    <div className="emf-admin-narrow emf-admin-stack emf-admin-share">
      <div>
        <h2 className="emf-admin-h2">{t('share.title')}</h2>
        <p className="emf-admin-muted">{t('share.desc')}</p>
      </div>
      {state.publishedRev === null ? (
        <Banner
          variant="alert"
          title={t('share.draft')}
          action={
            !readOnly && openPublish ? (
              <Button variant="secondary" onClick={openPublish} data-testid="emforms-share-publish">
                {t('share.draft.publish')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      <section className="emf-admin-card" aria-labelledby="emf-share-link">
        <header className="emf-admin-card__head">
          <LinkSimple size={18} aria-hidden="true" />
          <div>
            <h3 id="emf-share-link" className="emf-admin-h3">
              {t('share.link.title')}
            </h3>
            <p className="emf-admin-muted">{t('share.link.desc')}</p>
          </div>
        </header>
        <div className="emf-admin-card__body emf-admin-stack">
          <div className="emf-admin-inline">
            <input
              className="emf-admin-input"
              readOnly
              value={url}
              aria-label={t('share.link.label')}
              data-testid="emforms-share-url"
            />
            <CopyButton
              text={url}
              label={t('share.link.copy')}
              done={t('care.share.copiedLink')}
              testId="emforms-share-copy"
            />
            <a className="emf-admin-btn-link" href={url} target="_blank" rel="noreferrer">
              <ArrowSquareOut size={16} aria-hidden="true" /> {t('common.open')}
            </a>
          </div>
          <FormPageCheck query={check} />
          <div className="emf-admin-field">
            <label htmlFor={slugId} className="emf-admin-label">
              {t('share.slug')}
            </label>
            <div className="emf-admin-inline emf-admin-share-slug">
              <span className="emf-admin-share-slug__prefix" aria-hidden="true">
                /f/
              </span>
              <input
                id={slugId}
                className="emf-admin-input emf-admin-input--mono"
                value={slug}
                maxLength={63}
                disabled={readOnly}
                aria-invalid={slugError ? true : undefined}
                aria-describedby={`${slugId}-hint`}
                onChange={(e) => setSlug(e.currentTarget.value.toLowerCase())}
                data-testid="emforms-share-slug"
              />
              {!readOnly ? (
                <Button
                  variant="secondary"
                  disabled={Boolean(slugError) || slug === state.slug || !slug}
                  onClick={() => dispatch({ type: 'setSlug', slug })}
                >
                  {t('share.slug.save')}
                </Button>
              ) : null}
            </div>
            <span id={`${slugId}-hint`} className={slugError ? 'emf-admin-error-text' : 'emf-admin-help'}>
              {slugError ??
                (slug === state.slug
                  ? t('share.slug.same')
                  : t(state.publishedRev === null ? 'share.slug.help' : 'share.slug.help.live'))}
            </span>
          </div>
          {hidden.map((f) => (
            <p key={f.id} className="emf-admin-help">
              {t('share.hidden.body', {
                param: String((f.settings as { param?: string }).param ?? f.id),
                num: numbers.get(f.id) ?? 'H',
              })}
            </p>
          ))}
        </div>
      </section>
      <section className="emf-admin-card" aria-labelledby="emf-share-block">
        <header className="emf-admin-card__head">
          <Cube size={18} aria-hidden="true" />
          <div>
            <h3 id="emf-share-block" className="emf-admin-h3">
              {t('share.block.title')}
            </h3>
            <p className="emf-admin-muted">{t('share.block.desc')}</p>
          </div>
        </header>
        <ol className="emf-admin-card__body emf-admin-steps emf-admin-steps--numbered">
          <li>{t('share.block.1')}</li>
          <li>{t('share.block.2')}</li>
          <li>{t('share.block.3', { title: state.title })}</li>
          <li>{t('share.block.4')}</li>
        </ol>
      </section>
      <section className="emf-admin-card" aria-labelledby="emf-share-astro">
        <header className="emf-admin-card__head">
          <Code size={18} aria-hidden="true" />
          <div>
            <h3 id="emf-share-astro" className="emf-admin-h3">
              {t('share.astro.title')}
            </h3>
            <p className="emf-admin-muted">{t('share.astro.desc')}</p>
          </div>
        </header>
        <div className="emf-admin-card__body">
          <div className="emf-admin-snippet">
            <pre className="emf-admin-code emf-admin-snippet__code">
              <code>{astro}</code>
            </pre>
            <CopyButton text={astro} label={t('common.copy')} done={t('care.share.copiedCode')} iconOnly />
          </div>
        </div>
      </section>
    </div>
  );
}

export default ShareTab;

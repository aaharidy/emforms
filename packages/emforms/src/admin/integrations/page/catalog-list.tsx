/**
 * Catalog List
 *
 * Registered integrations grouped by category, each with a Connect button. Free shows its 4; Pro adds its own
 * through the registry (no locked tiles in Free).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { IntegrationSummary } from '@emforms/sdk';
import { CATEGORY_ORDER, tileLetters } from '../format';
import { type IntegrationMessageKey, ti } from '../i18n';

/**
 * Catalog List Props
 */
export interface CatalogListProps {
  /**
   * Registered integrations.
   */
  catalog: IntegrationSummary[];

  /**
   * Opens the connect dialog.
   */
  onConnect: (integration: IntegrationSummary) => void;
}

/** Renders the groups. */
export function CatalogList({ catalog, onConnect }: CatalogListProps): ReactElement {
  const labels = catalog.map((i) => i.label);
  return (
    <div className="emf-int-catalog" data-testid="emforms-catalog">
      {CATEGORY_ORDER.map((cat) => {
        const items = catalog.filter((i) => i.category === cat);
        if (items.length === 0) return null;
        const desc = cat === 'automation' ? ti('int.catalog.automation.desc') : null;
        return (
          <section key={cat} className="emf-int-group" aria-labelledby={`emf-int-cat-${cat}`}>
            <h2 id={`emf-int-cat-${cat}`} className="emf-int-group__title">
              {ti(`int.catalog.${cat}` as IntegrationMessageKey)}
            </h2>
            {desc ? <p className="emf-int-muted">{desc}</p> : null}
            <ul className="emf-int-cards">
              {items.map((i) => (
                <li key={i.id} className="emf-int-card">
                  <span className="emf-int-tile" aria-hidden="true">
                    {tileLetters(i.label, labels)}
                  </span>
                  <span className="emf-int-card__text">
                    <span className="emf-int-name__label">{i.label}</span>
                    <span className="emf-int-name__meta">{i.summary ?? ''}</span>
                  </span>
                  <Button
                    size="base"
                    variant="secondary"
                    aria-label={ti('int.catalog.connect', { label: i.label })}
                    onClick={() => onConnect(i)}
                    data-testid={`emforms-connect-${i.id.replace('/', '-')}`}
                  >
                    {ti('int.catalog.connectShort')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default CatalogList;

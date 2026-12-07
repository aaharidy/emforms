/**
 * emforms Admin Module
 *
 * The object EmDash loads for this plugin's admin UI. Add-ons extend core pages only through their own `emforms` slots.
 */

/**
 * Internal Dependencies
 */
import 'emforms/admin.css';
import { AnalyticsPage } from './pages/analytics';
import { BuilderPage } from './pages/builder';
import { EntriesPage } from './pages/entries';
import { ImportPage } from './import';
import { IntegrationsPage } from './integrations';
import { FormsPage } from './pages/forms';
import { SettingsPage } from './pages/settings';
import { FormsHealthWidget } from './widgets/forms-health';
import { RecentEntriesWidget } from './widgets/recent-entries';

export const pages = {
  '/': FormsPage,
  '/edit': BuilderPage,
  '/entries': EntriesPage,
  '/integrations': IntegrationsPage,
  '/analytics': AnalyticsPage,
  '/settings': SettingsPage,
  '/import': ImportPage,
};

export const widgets = { 'recent-entries': RecentEntriesWidget, 'forms-health': FormsHealthWidget };

export const fields = {};

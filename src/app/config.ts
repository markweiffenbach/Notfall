// Kennungen dieser App für die gemeinsamen Bausteine (src/shared/). Nie ändern: Daten, Schlüssel
// und ältere Austauschdateien hängen daran.
import type { AppConfig } from '../shared/app';

export const APP: AppConfig = {
  db: 'notfallordner',
  name: 'Notfallordner',
  passkeyInfo: 'notfall-passkey',
  exchange: { format: 'notfallordner-austausch', label: 'des Notfallordners' },
};

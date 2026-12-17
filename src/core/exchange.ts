// Austauschdatei zwischen zwei iPhones (z. B. per AirDrop): alle Datensätze, verschlüsselt mit dem
// Austausch-Passwort. Die Verschlüsselung steckt im gemeinsamen Baustein src/shared/sealed.ts.
import { ExchangeError, EXCHANGE_ROUNDS, openJSON, sealJSON } from '../shared/sealed';
import { NotfallData, isNotfallData } from './model';

export { ExchangeError };

export function encryptExchange(data: NotfallData, password: string, rounds = EXCHANGE_ROUNDS): Promise<string> {
  return sealJSON(data, password, rounds);
}

export async function decryptExchange(text: string, password: string): Promise<NotfallData> {
  const data = await openJSON(text, password);
  if (!isNotfallData(data)) throw new ExchangeError('format');
  return data;
}

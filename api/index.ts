import type { IncomingMessage, ServerResponse } from 'http';
import { app } from './_app';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const sipasPath = parsed.searchParams.get('__sipas_path');
      if (sipasPath) {
        parsed.searchParams.delete('__sipas_path');
        const remainingQs = parsed.searchParams.toString();
        const normalizedPath = sipasPath.startsWith('/') ? sipasPath : `/${sipasPath}`;
        req.url = remainingQs ? `${normalizedPath}?${remainingQs}` : normalizedPath;
      }
    } catch {
      // Preserve original req.url if URL parsing fails
    }
  }

  return app(req as never, res as never);
}

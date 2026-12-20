import { listEditorialLitterBoxes } from '../../data/products/index.mjs';
import { buildMarketReport } from '../../lib/market-report.mjs';

export function GET() {
  return Response.json(buildMarketReport(listEditorialLitterBoxes()));
}

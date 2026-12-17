import { getTuftAndPawPromo } from '../../lib/promos.mjs';

export function GET() {
  return Response.json(getTuftAndPawPromo());
}

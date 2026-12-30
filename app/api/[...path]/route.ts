import { handleApi } from "../../../server/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request) {
  return handleApi(request);
}

export function POST(request: Request) {
  return handleApi(request);
}

export function PATCH(request: Request) {
  return handleApi(request);
}

export function PUT(request: Request) {
  return handleApi(request);
}

export function DELETE(request: Request) {
  return handleApi(request);
}

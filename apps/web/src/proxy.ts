export { auth as proxy } from "@/auth";

export const config = {
  // Everything except the sign-in page, Auth.js endpoints and static assets.
  matcher: ["/((?!sign-in|api/auth|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};

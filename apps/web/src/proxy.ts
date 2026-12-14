export { auth as proxy } from "@/auth";

export const config = {
  // Everything except the sign-in page, Auth.js endpoints, the desktop app's own
  // routes (they check the token the app started the server with) and static assets.
  matcher: ["/((?!sign-in|api/auth|api/desktop/|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};

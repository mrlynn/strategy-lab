export { auth as proxy } from "@/auth";

export const config = {
  // Everything except the sign-in page, the phone pairing link (it checks its own code),
  // the home-screen app manifest and icon, Auth.js endpoints, the desktop app's own
  // routes (they check the token the app started the server with) and static assets.
  matcher: [
    "/((?!sign-in|pair$|manifest.webmanifest|apple-icon.png|icon-512.png|api/auth|api/desktop/|_next/static|_next/image|favicon.ico|icon.svg).*)",
  ],
};

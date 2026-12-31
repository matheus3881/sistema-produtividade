import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/session';

const PUBLIC_PATHS = ['/api/health', '/manifest.webmanifest', '/manifest.json', '/favicon.ico'];

function isPublicAsset(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  return pathname.startsWith('/_next/') || pathname.startsWith('/icons/');
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicAsset(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authenticated = await verifySessionToken(token, process.env.AUTH_SECRET);

  if (pathname === '/login') {
    if (authenticated) {
      const target = request.nextUrl.clone();
      target.pathname = '/hoje';
      target.search = '';
      return NextResponse.redirect(target);
    }
    return NextResponse.next();
  }

  if (!authenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|manifest\\.webmanifest).*)'],
};

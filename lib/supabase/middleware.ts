import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { travelLanguage, travelLanguageHeader } from "../travel-language";
import { validateDeploymentEnvironment } from "../environment.mjs";
import { supabasePublishableKey, supabaseUrl } from "./config";

type CookieWrite = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

const publicRoutes = new Set([
  "/login",
  "/inquire",
  "/travel",
  "/api/health",
  "/api/v1/inquiry",
  "/api/stripe/webhooks",
]);

function isPublicRoute(pathname: string) {
  return publicRoutes.has(pathname);
}

function unauthorizedResponse(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("error", "authentication_required");

  return NextResponse.redirect(loginUrl);
}

function forbiddenResponse(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Owner access required." },
      { status: 403 },
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("error", "unauthorized");

  return NextResponse.redirect(loginUrl);
}

export async function updateSession(request: NextRequest) {
  validateDeploymentEnvironment(process.env);
  const pathname = request.nextUrl.pathname;
  const routeIsPublic = isPublicRoute(pathname);

  const publicTravel = pathname === "/travel" || pathname === "/inquire";
  const requestedLanguages = request.nextUrl.searchParams.getAll("lang");
  const language = travelLanguage(
    publicTravel && requestedLanguages.length === 1 ? requestedLanguages[0] : undefined,
  );

  function continueRequest() {
    // Rebuild after Supabase refreshes request cookies and ignore caller-provided locale headers.
    const headers = new Headers(request.headers);
    headers.set(travelLanguageHeader, language);
    return NextResponse.next({ request: { headers } });
  }

  let response = continueRequest();

  if (!supabaseUrl || !supabasePublishableKey) {
    if (routeIsPublic) {
      return response;
    }

    return new NextResponse("Authentication service is not configured.", {
      status: 503,
    });
  }

  try {
    const supabase = createServerClient(
      supabaseUrl,
      supabasePublishableKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet: CookieWrite[]) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );

            response = continueRequest();

            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
          },
        },
      },
    );

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (routeIsPublic) {
      return response;
    }

    if (userError || !user) {
      return unauthorizedResponse(request);
    }

    const { data: owner, error: ownerError } = await supabase
      .from("app_users")
      .select("id")
      .eq("auth_user_id", user.id)
      .eq("role", "owner")
      .maybeSingle();

    if (ownerError) {
      return new NextResponse("Authorization service is unavailable.", {
        status: 503,
      });
    }

    if (!owner) {
      return forbiddenResponse(request);
    }

    return response;
  } catch {
    if (routeIsPublic) {
      return response;
    }

    return new NextResponse("Authentication service is unavailable.", {
      status: 503,
    });
  }
}

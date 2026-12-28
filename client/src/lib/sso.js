// Begent 계정(SSO) 로그인 — 웹은 서버 리다이렉트 흐름, 안드로이드 앱은 시스템 브라우저 + 커스텀 스킴
import { Capacitor } from '@capacitor/core';
import { api, SERVER_URL } from './api.js';

export const isNative = () => Capacitor.isNativePlatform();

let configP = null;
/** { sso, accountUrl, signupUrl, logoutUrl, appRedirect, issuer, clientId } */
export function getAuthConfig() {
  if (!configP) configP = api('/api/auth/config').catch((e) => ((configP = null), Promise.reject(e)));
  return configP;
}

const b64u = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const TX_KEY = 'bg_sso_tx';

/** 로그인 시작. 웹은 페이지를 이동하고, 앱은 시스템 브라우저(Custom Tab)를 연다 */
export async function startSsoLogin() {
  if (!isNative()) {
    const back = window.location.pathname + window.location.search;
    window.location.href = `${SERVER_URL}/auth/sso/start?return=${encodeURIComponent(back)}`;
    return;
  }
  const cfg = await getAuthConfig();
  const verifier = rand(32);
  const state = rand(16);
  const challenge = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  // 앱이 백그라운드로 갔다 돌아오므로 localStorage 에 보관
  localStorage.setItem(TX_KEY, JSON.stringify({ verifier, state, at: Date.now() }));
  const u = new URL(`${cfg.issuer}/authorize`);
  u.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.appRedirect,
    response_type: 'code',
    scope: 'openid profile email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url: u.toString() });
}

/**
 * 앱으로 돌아온 커스텀 스킴 URL 처리 → 서버 교환 결과 { token, user } | { needLink, linkToken, profile }.
 * 우리 콜백이 아니면 null.
 */
export async function handleAppUrl(url) {
  const cfg = await getAuthConfig();
  if (!cfg.appRedirect || !String(url || '').startsWith(cfg.appRedirect)) return null;
  import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {});
  const q = new URL(url).searchParams;
  const tx = JSON.parse(localStorage.getItem(TX_KEY) || 'null');
  localStorage.removeItem(TX_KEY);
  if (q.get('error')) {
    if (q.get('error') === 'access_denied') return null;
    throw new Error(`로그인 실패: ${q.get('error_description') || q.get('error')}`);
  }
  if (!tx || tx.state !== q.get('state') || Date.now() - tx.at > 15 * 60_000) {
    throw new Error('로그인 요청 정보가 맞지 않습니다. 다시 시도해 주세요.');
  }
  return api('/api/auth/sso/exchange', {
    method: 'POST',
    body: { code: q.get('code'), code_verifier: tx.verifier, redirect_uri: cfg.appRedirect },
  });
}

/** 웹 콜백 후 주소에 붙어 온 sso_ticket / sso_error 를 읽고 주소에서 지운다 */
export function takeTicketFromUrl() {
  const u = new URL(window.location.href);
  const ticket = u.searchParams.get('sso_ticket');
  const error = u.searchParams.get('sso_error');
  if (!ticket && !error) return null;
  u.searchParams.delete('sso_ticket');
  u.searchParams.delete('sso_error');
  window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
  return { ticket, error };
}

/** SSO 계정 관리 등 외부 페이지 열기 */
export async function openExternal(url) {
  if (isNative()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

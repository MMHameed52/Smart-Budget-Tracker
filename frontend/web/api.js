// Local frontend uses the separate API server. For deployment, set a public HTTPS API URL here,
// or use an empty string when Person 1 serves both through the same origin.
const API_BASE = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? 'http://localhost:3000/api' : '/api';
const api = {
  token: sessionStorage.getItem('budgetToken') || '',
  async request(path, {method='GET', body, headers: supplied={}}={}) {
    const headers = new Headers(supplied);
    const token = this.token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (body != null && !(body instanceof Blob)) {
      headers.set('Content-Type','application/json'); body = JSON.stringify(body);
    }
    const response = await fetch(API_BASE+path,{method,headers,body,signal:AbortSignal.timeout(60000)});
    const data = response.status===204 ? null : await response.json().catch(()=>null);
    if (!response.ok) {
      if (response.status===401 && token && token===this.token) {
        this.saveToken(''); window.dispatchEvent(new Event('session-expired'));
      }
      const error = new Error(data?.error || `Request failed (${response.status})`); error.status=response.status; throw error;
    }
    return data;
  },
  saveToken(token) {this.token=token; if(token) sessionStorage.setItem('budgetToken',token); else sessionStorage.removeItem('budgetToken');}
};

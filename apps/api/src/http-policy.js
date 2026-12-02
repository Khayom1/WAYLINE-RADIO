export const CORS_ALLOWED_HEADERS = 'Content-Type,Authorization,X-Company-ID,X-Audio-Filename';
export const CORS_ALLOWED_METHODS = 'GET,HEAD,POST,PATCH,DELETE,OPTIONS';
export const CORS_EXPOSED_HEADERS = 'Accept-Ranges,Content-Range,Content-Disposition';
export const CONTENT_SECURITY_POLICY = "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; media-src 'self' https:; connect-src 'self' https:; worker-src 'self'";

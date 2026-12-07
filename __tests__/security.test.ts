import { isSafeApiUrl } from '../lib/api/backend';

describe('Client transport & security guards', () => {
  it('enforces HTTPS for cloud sync API URLs', () => {
    expect(isSafeApiUrl('https://budgeto-vrj9.onrender.com')).toBe(true);
    expect(isSafeApiUrl('http://budgeto-vrj9.onrender.com')).toBe(false);
    expect(isSafeApiUrl('http://evil.example.com/api')).toBe(false);
    expect(isSafeApiUrl('')).toBe(false);
  });
});

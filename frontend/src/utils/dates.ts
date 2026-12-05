import dayjs from 'dayjs';

// same range as the backend accepts, guards against typos like "0019" or "2222"
export const MIN_DATE = dayjs('1900-01-01');
export const MAX_DATE = dayjs('2100-12-31');

/**
 * Produces a deterministic Expo SecureStore key for a portfolio ID.
 *
 * SecureStore accepts only ASCII letters, digits, ".", "_" and "-".
 * Profile IDs are application data and may contain punctuation or Unicode,
 * so encode each UTF-16 code unit as four hex characters before using it.
 */
const PROFILE_TOKEN_PREFIX = 'profile-token_';

export const profileTokenStorageKey = (profileId: string): string => {
  if (typeof profileId !== 'string' || profileId.length === 0) {
    throw new Error('Идентификатор портфеля пуст');
  }

  let encodedId = '';
  for (let index = 0; index < profileId.length; index += 1) {
    encodedId += profileId.charCodeAt(index).toString(16).padStart(4, '0');
  }

  const key = PROFILE_TOKEN_PREFIX + encodedId;
  if (!/^[A-Za-z0-9._-]+$/.test(key)) {
    throw new Error('Сформирован недопустимый ключ защищённого хранилища');
  }
  return key;
};

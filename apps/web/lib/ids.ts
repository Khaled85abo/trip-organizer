/** A Parse object id as the app creates them. Pages answer 404 for anything else. */
export const isObjectId = (id: string): boolean => /^[A-Za-z0-9]{1,32}$/.test(id);

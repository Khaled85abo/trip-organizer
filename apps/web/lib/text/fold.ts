/**
 * Search text without the differences people do not type: case, accents and
 * marks, Nordic letters, and Arabic spelling variants. So "stromkajen" finds
 * "Strömkajen", "tromso" finds "Tromsø", "اوبر" finds "أوبر", "قهوه" finds
 * "قهوة" and "مستشفي" finds "مستشفى".
 */
export function fold(text: string): string {
  return (
    text
      // Splits letters from their marks: accents, Arabic short vowels, hamza above or below alef.
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLocaleLowerCase('en')
      .replace(/ø/g, 'o')
      .replace(/æ/g, 'ae')
      .replace(/ß/g, 'ss')
      .replace(/đ/g, 'd')
      .replace(/ł/g, 'l')
      // Arabic: alef wasla to alef, taa marbuta to haa, alef maqsura to yaa, no tatweel.
      .replace(/ٱ/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ـ/g, '')
      // Persian and Urdu kaf and yaa, as Arabic keyboards type them.
      .replace(/ک/g, 'ك')
      .replace(/ی/g, 'ي')
  );
}

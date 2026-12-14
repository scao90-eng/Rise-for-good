export const CATEGORIE_SPESA: Record<string, string> = {
  gestoria: 'Gestoría / commercialista', ads: 'ADS / Marketing', tutor: 'Tutor e consulenze',
  formazione: 'Formazione', software: 'Software e strumenti', tasse: 'Tasse e imposte', banca: 'Banca e commissioni', altro: 'Altro',
};
export const CATEGORIE_ENTRATA: Record<string, string> = {
  individuali: 'Sessioni individuali', manuali: 'Manuali', infoprodotti: 'Infoprodotti', altro: 'Altre entrate',
};
export const CATEGORIE_DIVIDENDO: Record<string, string> = { dividendo: 'Dividendi soci' };

export const categoriaLabel = (tipo: string, c: string) =>
  (tipo === 'spesa' ? CATEGORIE_SPESA : tipo === 'entrata' ? CATEGORIE_ENTRATA : CATEGORIE_DIVIDENDO)[c] ?? c;

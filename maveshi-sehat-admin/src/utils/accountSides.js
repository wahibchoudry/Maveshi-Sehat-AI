// One account can be used as a farmer and as a vet. `vet_status` belongs to people who registered as farmers.
export const isVet = (user) => user.role === 'vet' || user.vet_status === 'verified';
export const isOwner = (user) => user.role === 'farmer' || !!user.farmer_since;

export const describeSides = (user) => {
  if (isVet(user) && isOwner(user)) return 'Livestock Owner & Vet';
  return isVet(user) ? 'Veterinary Doctor' : 'Livestock Owner';
};

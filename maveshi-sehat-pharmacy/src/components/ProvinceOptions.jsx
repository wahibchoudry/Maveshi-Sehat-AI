const PROVINCES = {
  'Punjab': 'Punjab',
  'Sindh': 'Sindh',
  'Khyber Pakhtunkhwa': 'Khyber Pakhtunkhwa (KPK)',
  'Balochistan': 'Balochistan',
  'Islamabad Capital Territory': 'Islamabad Capital Territory',
  'Gilgit-Baltistan': 'Gilgit-Baltistan',
  'Azad Jammu & Kashmir': 'Azad Jammu & Kashmir (AJK)'
};

/** Options of a province <select>. */
export default function ProvinceOptions() {
  return (
    <>
      <option value="" disabled>Select Province</option>
      {Object.entries(PROVINCES).map(([value, label]) => (
        <option key={value} value={value}>{label}</option>
      ))}
    </>
  );
}

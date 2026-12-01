// People shown on the Find people page. Demo data: real, unedited profile
// photos will replace the painted faces once accounts exist.
const FIRST = ['Mira','Kenji','Willa','Aarav','Sana','Leo','Ivy','Omar','Zoe','Ravi','Lena','Theo','Yuki','Noah','Ana','Ben',
  'Priya','Diego','Amara','Felix','Nadia','Kai','Elena','Tariq','Hana','Luca','Maya','Jonas','Isha','Mateo','Chloe','Arjun',
  'Sofia','Emeka','Lina','Hugo','Rhea','Sami','Nora','Dev','Aiko','Rafael','Zara','Ilya','Meera','Tom','Leila','Kofi',
  'Ines','Vikram','Mei','Oskar','Asha','Pablo','Freya','Bilal'];
const CITY = ['Mumbai','Lisbon','Osaka','Berlin','Lagos','Toronto','Seoul','Mexico City','Paris','Nairobi','Melbourne','Istanbul','Bengaluru','São Paulo','Oslo','Cairo'];

export const PEOPLE = FIRST.map((name, i) => ({
  id: 'p' + i,
  name,
  city: CITY[(i * 7) % CITY.length],
  initials: name.slice(0, 2).toUpperCase(),
  color: `hsl(${(i * 137.5) % 360} 65% 62%)`,
  face: i,                       // seed for the painted placeholder face
}));

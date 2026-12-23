const question = (text, options, correctIndex) => ({text, options, correctIndex, timeLimitSec:20, points:1000});
export const samples = [
  {id:'sample-space', title:'Solar System Sprint', category:'science', description:'From rocky worlds to ringed giants, how well do you know our cosmic neighborhood?', questionCount:3, tags:['space'], questions:[
    question('Which planet has the most visible ring system?', ['Mars','Saturn','Venus','Mercury'], 1),
    question('Which planet is closest to the Sun?', ['Earth','Venus','Mercury','Mars'], 2),
    question('What is the largest planet in our solar system?', ['Jupiter','Neptune','Earth','Saturn'], 0)]},
  {id:'sample-world', title:'World Capitals', category:'geography', description:'A trip around the world through the cities that call themselves capitals.', questionCount:3, questions:[
    question('What is the capital of Japan?', ['Kyoto','Tokyo','Seoul','Beijing'], 1),
    question('What is the capital of Canada?', ['Toronto','Vancouver','Ottawa','Montreal'], 2),
    question('What is the capital of Portugal?', ['Lisbon','Madrid','Porto','Rome'], 0)]},
  {id:'sample-film', title:'The Movie Reel', category:'pop culture', description:'Lights, camera, questions. Test your knowledge of the big screen.', questionCount:3, questions:[
    question('In which film does a wooden puppet wish to become a real boy?', ['Dumbo','Pinocchio','Bambi','Fantasia'], 1),
    question('What is the name of the cowboy in Toy Story?', ['Buzz','Andy','Woody','Rex'], 2),
    question('Which film features a school called Hogwarts?', ['Harry Potter','Narnia','The Hobbit','Matilda'], 0)]},
  {id:'sample-history', title:'Through the Ages', category:'history', description:'Explore defining moments and ancient civilizations.', questionCount:3, questions:[
    question('Which civilization built the pyramids at Giza?', ['Romans','Egyptians','Mayans','Greeks'], 1),
    question('In which country was the printing press developed by Gutenberg?', ['Germany','Italy','France','Spain'], 0),
    question('The Renaissance began in which modern-day country?', ['England','Italy','Greece','Portugal'], 1)]},
  {id:'sample-music', title:'Vinyl Vault', category:'music', description:'A quick spin through instruments and musical history.', questionCount:3, questions:[
    question('How many strings does a standard violin have?', ['Three','Four','Five','Six'], 1),
    question('Which instrument has 88 keys on a standard model?', ['Piano','Organ','Accordion','Harpsichord'], 0),
    question('What does a conductor lead?', ['A choir or orchestra','A ballet only','A solo guitarist','A recording studio'], 0)]},
];
export const categories = ['All topics','Science','Geography','Pop culture','History','Music'];
export function artKind(category) {
  return categories.slice(1).map(x=>x.toLowerCase()).includes(category?.toLowerCase()) ? category.toLowerCase() : 'science';
}
export function titleCase(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : 'General';
}

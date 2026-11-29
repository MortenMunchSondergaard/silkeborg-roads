// Christiansvej og nabovejene i Voel: tagfarve for hvert hus aflaest fra et satellitbillede (median af tagfladen).
// Noeglen er bygningens nummer i data/map.json.
export const ROOF_COLORS = {
  18227: '#3e3f41',
  18228: '#514f51',
  18230: '#454348',
  18231: '#7b7676',
  18232: '#514f49',
  18233: '#555355',
  18234: '#4f4c51',
  18235: '#615d60',
  18236: '#595559',
  18237: '#5f5d60',
  18238: '#4b494c',
  18239: '#6a676a',
  18240: '#646264',
  18241: '#736b6b',
  18242: '#777372',
  18243: '#47454a',
  18244: '#494549',
  18245: '#484348',
  18246: '#454547',
  18247: '#56504f',
  18249: '#4f4c4c',
  18251: '#837e7d',
  18252: '#b7896d',
  18253: '#626063',
  18254: '#1e1f24',
  18255: '#504f49',
  18256: '#4e4951',
  18258: '#6a6768',
  18259: '#4c4950',
  18260: '#676765',
  18261: '#4e4e4c',
  18266: '#424347',
  18527: '#504d4c',
  18528: '#55524f',
  19011: '#524f51',
  19012: '#4d4c4f',
  19013: '#6b686b',
  19014: '#4c4a4e',
  19015: '#6f6b6e',
  19016: '#716e72',
  19017: '#434145',
  19018: '#4c494a',
  19280: '#454549',
  19308: '#585552',
  19312: '#747173',
  19313: '#48474b',
  19315: '#454647',
  19316: '#393839',
  19319: '#424147',
  19320: '#4a484e',
  19321: '#454547',
  19322: '#544d4d',
  19323: '#403d45',
  19324: '#444449',
  19325: '#39363b',
  19326: '#636267',
  19327: '#3c393f',
  19591: '#464449',
  19592: '#414148',
  19593: '#6c696c',
  19594: '#645f63',
  19597: '#434246',
  19598: '#6a676b',
  19599: '#696769',
  19601: '#686467',
  19602: '#6b676a',
  19603: '#6b6568',
  19605: '#484549',
  19606: '#3e3e43',
  19607: '#464646',
  19608: '#625e60',
  19706: '#464447',
  19707: '#535157',
  19708: '#4e4d50'
};

/** Tagene er sorte, glaserede tegl (Look Around); satellitfarven giver kun lidt variation. Roedlige tage bliver til tegl. */
export function roofTone(hex) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (r > g + 18 && r > b + 25) return '#b8643e';
  const f = (v) => Math.round(30 + (v - 70) * 0.12).toString(16).padStart(2, '0');
  return '#' + f(r) + f(g) + f(b);
}

// facaderne paa Christiansvej er mest graabrun/beige tegl (set i Apple Kort Look Around)
const WALLS = ['#9b9185', '#8f877e', '#a39a8f', '#948b84', '#9e9488', '#888079'];
export const wallTone = (idx) => WALLS[(idx * 7919) % WALLS.length];

// huse set i Apple Kort Look Around: fladt tag, murfarve og moerk tagkant
export const SPECIAL = {
  19015: { flat: true, wall: '#878a8f', roof: '#40444a', fascia: '#3b3f46' },     // nr. 42: graa teglsten i langformat, fladt tag med carport
  19011: { wall: '#34373b', roof: '#2b2d31' },                                   // sort traebeklaedning
  18233: { wall: '#d8cfb8', roof: '#2d2f33' },                                   // nr. 30: lys gul tegl
  18228: { flat: true, wall: '#8a6a4f', roof: '#3a3d42', fascia: '#3c3f44' },     // fladt tag, traebeklaedning
  18239: { wall: '#b8b2a8' },                                                    // lys graa tegl
  18240: { flat: true, wall: '#cfccc6', roof: '#45484d', fascia: '#3e4146' },     // nr. 25: lys, fladt tag med garage
  18241: { wall: '#4b4a48' },                                                    // sort trae og graabrun tegl
  18243: { wall: '#26282b' },                                                    // sort traehus
  18252: { wall: '#9a4a36' },                                                    // nr. 4: roede mursten, roedt tegltag
  18253: { flat: true, wall: '#a8a296', roof: '#4a4d52', fascia: '#5a5d61' },     // lys tegl, naesten fladt tag
  18254: { wall: '#8a4b3c' },                                                    // roede mursten, sort glaseret tegl
  18255: { wall: '#e6e3dc' },                                                    // hvidt hus
  18256: { wall: '#a69a8a' },                                                    // nr. 1: lys beige tegl
  18260: { wall: '#3a3b3d' },                                                    // moerkt hus
  18261: { wall: '#bfae92' },                                                    // lys gullig tegl
  18528: { wall: '#9a8f83' },                                                    // graabrun tegl
  19013: { flat: true, wall: '#8c8d91', roof: '#40444a', fascia: '#3a3d42' },     // nr. 32: graa langformat-tegl, fladt tag
  19014: { wall: '#bdb9b2' },                                                    // lys graa tegl med carport
  19018: { wall: '#bdb9b2' },
  19280: { wall: '#cfccc6' },                                                    // lyst hus med solceller
};

/** Huse paa Christiansvej, der faar boegehaek ud mod vejen. */
export const HEDGE = new Set([18227, 18228, 18233, 18234, 18237, 18238, 18239, 18240, 18241, 18242, 18243, 18244, 18245, 18247, 18249, 18252, 18253, 18254, 18255, 18256,
  18259, 18260, 18261, 18266, 18527, 18528, 19011, 19012, 19013, 19014, 19016, 19017, 19018, 19280, 19601]);

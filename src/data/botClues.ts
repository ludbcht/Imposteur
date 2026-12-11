import crypto from 'crypto';
import type { WordCategory } from '../types/game.ts';

export const BOT_NAMES = [
  'Bot Léa',
  'Bot Hugo',
  'Bot Milo',
  'Bot Zoé',
  'Bot Lucas',
  'Bot Inès',
  'Bot Sacha',
  'Bot Nora',
];

const SPECIFIC_WORD_CLUES: Record<string, string[]> = {
  Pizza: ['Italie', 'Fromage', 'Four', 'Pâte', 'Part'],
  Croissant: ['Boulangerie', 'Beurre', 'Matin', 'Feuilleté', 'Café'],
  Sushi: ['Japon', 'Riz', 'Poisson', 'Baguettes', 'Soja'],
  Raclette: ['Hiver', 'Fromage', 'Fondue', 'Montagne', 'Chaud'],
  Chocolat: ['Cacao', 'Tablette', 'Sucré', 'Dessert', 'Fondant'],
  Pâtes: ['Italie', 'Sauce', 'Bouillir', 'Al dente', 'Spaghetti'],
  Burger: ['Pain', 'Steak', 'Frites', 'Fast-food', 'Sauce'],
  Crêpe: ['Bretagne', 'Poêle', 'Sucre', 'Chandeleur', 'Pâte'],
  Fromage: ['Lait', 'Affiné', 'Plateau', 'Odeur', 'Vache'],
  Glace: ['Froid', 'Cornet', 'Été', 'Boule', 'Fondre'],
  Café: ['Matin', 'Tasse', 'Noir', 'Réveil', 'Arôme'],
  Baguette: ['Boulanger', 'Croûte', 'Pain', 'France', 'Mie'],
  Frites: ['Pomme', 'Huile', 'Sel', 'Croustillant', 'Belgique'],
  Chien: ['Fidèle', 'Aboyer', 'Laisse', 'Os', 'Patte'],
  Chat: ['Moustache', 'Ronronner', 'Griffes', 'Félin', 'Lait'],
  Lion: ['Savane', 'Crinière', 'Rugir', 'Roi', 'Afrique'],
  Éléphant: ['Trompe', 'Défenses', 'Gris', 'Mémoire', 'Géant'],
  Dauphin: ['Océan', 'Saut', 'Intelligent', 'Nageoire', 'Sifflement'],
  Cheval: ['Galop', 'Selle', 'Crinière', 'Écurie', 'Fer'],
  Aigle: ['Plumes', 'Rapace', 'Ciel', 'Serres', 'Sommet'],
  Pingouin: ['Banquise', 'Froid', 'Noir', 'Glisse', 'Pôle'],
  Serpent: ['Venin', 'Écailles', 'Ramper', 'Langue', 'Siffler'],
  Clé: ['Serrure', 'Métal', 'Porte', 'Trousseau', 'Ouvrir'],
  Lunettes: ['Vue', 'Verres', 'Monture', 'Nez', 'Soleil'],
  Parapluie: ['Pluie', 'Toile', 'Manche', 'Orage', 'Mouillé'],
  Téléphone: ['Appel', 'Écran', 'Sonnerie', 'Poche', 'Batterie'],
  Montre: ['Poignet', 'Heure', 'Aiguilles', 'Temps', 'Bracelet'],
  Miroir: ['Reflet', 'Verre', 'Matin', 'Image', 'Salle'],
  Valise: ['Voyage', 'Roulettes', 'Vêtements', 'Aéroport', 'Bagage'],
  Paris: ['Seine', 'Métro', 'Capitale', 'Monument', 'Lumière'],
  Tokyo: ['Japon', 'Néon', 'Métropole', 'Shinkansen', 'Asie'],
  Londres: ['Tamise', 'Bus', 'Pluie', 'Royaume', 'Big Ben'],
  Rome: ['Colisée', 'Antiquité', 'Italie', 'Pape', 'Fontaine'],
  Avion: ['Ailes', 'Aéroport', 'Nuages', 'Pilote', 'Hublot'],
  Pompier: ['Incendie', 'Sirène', 'Échelle', 'Caserne', 'Eau'],
  Médecin: ['Stéthoscope', 'Ordonnance', 'Hôpital', 'Soin', 'Patient'],
  Boulanger: ['Farine', 'Four', 'Pétrin', 'Matin', 'Pain'],
  Astronaute: ['Espace', 'Fusée', 'Combinaison', 'Lune', 'Orbite'],
  Magicien: ['Chapeau', 'Carte', 'Illusion', 'Baguette', 'Lapin'],
  Titanic: ['Iceberg', 'Paquebot', 'Océan', 'Naufrage', 'Romantique'],
  'Harry Potter': ['Magie', 'Poudlard', 'Cicatrice', 'Sorcier', 'Balai'],
  'Star Wars': ['Galaxie', 'Sabre', 'Force', 'Vaisseau', 'Casque'],
  'Mario Kart': ['Course', 'Banane', 'Carapace', 'Circuit', 'Champignon'],
  Minecraft: ['Cubes', 'Pioche', 'Survie', 'Pixel', 'Construire'],
  Fortnite: ['Parachute', 'Île', 'Tempête', 'Construction', 'Victoire'],
  'Among Us': ['Vaisseau', 'Sabotage', 'Tâches', 'Suspect', 'Couleur'],
  Apple: ['Pomme', 'Écran', 'Californie', 'Minimaliste', 'Logo'],
  Nike: ['Virgule', 'Basket', 'Sport', 'Chaussure', 'Course'],
  Netflix: ['Série', 'Épisode', 'Canapé', 'Streaming', 'Rouge'],
  Ikea: ['Meuble', 'Notice', 'Suède', 'Vis', 'Montage'],
  Football: ['Ballon', 'But', 'Pelouse', 'Arbitre', 'Mi-temps'],
  Tennis: ['Raquette', 'Filet', 'Balle', 'Terre', 'Service'],
  Natation: ['Piscine', 'Lunettes', 'Longueur', 'Chlore', 'Maillot'],
  Ski: ['Neige', 'Piste', 'Bâtons', 'Télésiège', 'Hiver'],
  Cinéma: ['Écran', 'Popcorn', 'Fauteuil', 'Obscurité', 'Billet'],
  Hôpital: ['Urgence', 'Blouse', 'Couloir', 'Soins', 'Ambulance'],
  Smartphone: ['Écran', 'Tactile', 'Batterie', 'Application', 'Poche'],
  Wifi: ['Signal', 'Routeur', 'Connexion', 'Onde', 'Code'],
  'Tour Eiffel': ['Fer', 'Hauteur', 'Champ-de-Mars', 'Monument', 'Éclairage'],
  Joconde: ['Louvre', 'Sourire', 'Tableau', 'Portrait', 'Regard'],
};

const CATEGORY_CIVILIAN_CLUES: Record<WordCategory, string[]> = {
  'Cuisine et alimentation': ['Saveur', 'Table', 'Recette', 'Assiette', 'Appétit', 'Cuisson', 'Ingrédient', 'Gourmand'],
  Animaux: ['Nature', 'Sauvage', 'Instinct', 'Habitat', 'Espèce', 'Pattes', 'Faune', 'Cri'],
  'Objets du quotidien': ['Utile', 'Maison', 'Main', 'Pratique', 'Tiroir', 'Quotidien', 'Matériau', 'Outil'],
  'Voyages et destinations': ['Carte', 'Départ', 'Horizon', 'Séjour', 'Valise', 'Culture', 'Découverte', 'Billet'],
  Métiers: ['Travail', 'Tenue', 'Savoir-faire', 'Équipe', 'Mission', 'Carrière', 'Atelier', 'Compétence'],
  Célébrités: ['Scène', 'Succès', 'Public', 'Carrière', 'Icône', 'Média', 'Talent', 'Célèbre'],
  'Films et séries': ['Scénario', 'Écran', 'Personnage', 'Tournage', 'Affiche', 'Suspense', 'Acteur', 'Réplique'],
  'Jeux vidéo': ['Manette', 'Niveau', 'Écran', 'Score', 'Quête', 'Personnage', 'Mode', 'Partie'],
  Marques: ['Logo', 'Publicité', 'Boutique', 'Slogan', 'Produit', 'Style', 'Client', 'Enseigne'],
  Sport: ['Équipe', 'Compétition', 'Entraînement', 'Score', 'Arbitre', 'Terrain', 'Effort', 'Médaille'],
  Lieux: ['Espace', 'Visite', 'Adresse', 'Ambiance', 'Entrée', 'Public', 'Quartier', 'Bâtiment'],
  Technologie: ['Écran', 'Numérique', 'Réseau', 'Signal', 'Batterie', 'Futur', 'Capteur', 'Connecté'],
  'Culture générale': ['Histoire', 'Savoir', 'Symbole', 'Époque', 'Patrimoine', 'Monde', 'Science', 'Mémoire'],
  'Humour et situations absurdes': ['Gêne', 'Comique', 'Imprévu', 'Galère', 'Rire', 'Quiproquo', 'Bizarre', 'Classique'],
};

const IMPOSTOR_BLUFF_CLUES = [
  'Classique',
  'Populaire',
  'Connu',
  'Spécial',
  'Indispensable',
  'Typique',
  'Original',
  'Moderne',
  'Surprenant',
  'Précis',
  'Incontournable',
  'Particulier',
];

export function generateBotClue(params: {
  isImpostor: boolean;
  secretWord: string | null;
  category: WordCategory;
  categoryHint: string | null;
  alreadyUsedClues: string[];
}): string {
  const usedLower = new Set(params.alreadyUsedClues.map((c) => c.toLowerCase()));

  if (!params.isImpostor && params.secretWord) {
    const specific = SPECIFIC_WORD_CLUES[params.secretWord] || [];
    const availableSpecific = specific.filter((c) => !usedLower.has(c.toLowerCase()));
    if (availableSpecific.length > 0) {
      return availableSpecific[crypto.randomInt(0, availableSpecific.length)];
    }

    const catPool = CATEGORY_CIVILIAN_CLUES[params.category] || CATEGORY_CIVILIAN_CLUES['Culture générale'];
    const availableCat = catPool.filter((c) => !usedLower.has(c.toLowerCase()));
    if (availableCat.length > 0) {
      return availableCat[crypto.randomInt(0, availableCat.length)];
    }
  }

  // Impostor bot logic: if it knows the category (category_hint mode), pick a subtle category clue
  if (params.isImpostor && params.categoryHint && params.categoryHint in CATEGORY_CIVILIAN_CLUES) {
    const catPool = CATEGORY_CIVILIAN_CLUES[params.categoryHint as WordCategory];
    const available = catPool.filter((c) => !usedLower.has(c.toLowerCase()));
    if (available.length > 0) {
      return available[crypto.randomInt(0, available.length)];
    }
  }

  // Otherwise impostor bot uses subtle vague bluff words
  const bluffPool = IMPOSTOR_BLUFF_CLUES.filter((c) => !usedLower.has(c.toLowerCase()));
  if (bluffPool.length > 0) {
    return bluffPool[crypto.randomInt(0, bluffPool.length)];
  }

  return 'Intéressant';
}

export function isVagueBluffClue(clue: string): boolean {
  const lower = clue.trim().toLowerCase();
  return IMPOSTOR_BLUFF_CLUES.some((b) => b.toLowerCase() === lower);
}

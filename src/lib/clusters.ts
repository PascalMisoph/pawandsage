export type ClusterSlug = 'behavior' | 'enrichment' | 'new-cat' | 'seasonal' | 'health-safety';

export interface ClusterLink {
  href: string;
  label: string;
}

export interface ClusterFaq {
  question: string;
  answer: string;
}

export interface ClusterConfig {
  slug: ClusterSlug;
  title: string;
  description: string;
  /** Meta description for the hub page (120-155 chars). `description` stays the visible tagline. */
  metaDescription: string;
  intro: string;
  featured: string;
  featuredTitle: string;
  featuredLabel: string;
  nextReads: ClusterLink[];
  faq: ClusterFaq[];
  orderedPosts: string[];
}

export const clusterConfigs: ClusterConfig[] = [
  {
    slug: 'behavior',
    title: 'Behavior',
    description: 'What your cat is actually telling you, and how to listen.',
    metaDescription: 'Why cats stare, bite when petted, knock things over or wake you at 3 AM, plus scratching and nail care: clear cat behavior guides with practical fixes.',
    intro:
      'Behavior articles help you decode the signals behind attention-seeking, staring, night waking, overstimulation, and other common patterns that can feel random until you see the logic underneath them.',
    featured: '/blog/why-cat-wakes-you-3am',
    featuredTitle: 'Why does my cat wake me up at 3 AM?',
    featuredLabel: 'Start with this guide',
    nextReads: [
      { href: '/blog/signs-cat-is-bored#knocking-things-off-tables', label: 'Why cats knock things off tables' },
    ],
    faq: [
      {
        question: 'What should I read first if my cat is doing something strange?',
        answer: 'Start with the article that best matches the specific behavior, then read laterally within the behavior cluster for the deeper pattern behind it.',
      },
      {
        question: 'Are these articles a substitute for a vet?',
        answer: 'No. They are meant to help you understand common behavior and notice when a pattern may need veterinary attention.',
      },
    ],
    orderedPosts: [
      'cat-peeing-outside-litter-box',
      'cat-sitting-in-litter-box',
      'cat-not-covering-poop',
      'why-cat-wakes-you-3am',
      'cat-nail-clippers-vs-grinder',
    ],
  },
  {
    slug: 'enrichment',
    title: 'Enrichment',
    description: 'Small changes that turn a flat indoor life into a rich one.',
    metaDescription: 'Indoor cat enrichment guides: puzzle feeders, interactive toys, window perches, cat walls and daily routines that keep a bored indoor cat busy.',
    intro:
      'The enrichment section focuses on boredom prevention, play structure, hunting outlets, and environmental upgrades that make indoor life more satisfying for cats and easier for owners.',
    featured: '/blog/indoor-cat-enrichment-ideas',
    featuredTitle: '20 indoor cat enrichment ideas',
    featuredLabel: 'Start with this guide',
    nextReads: [
      { href: '/blog/best-interactive-cat-toys', label: 'Best interactive toys for indoor cats' },
      { href: '/blog/best-puzzle-feeders-cats', label: 'Best puzzle feeders for fast eaters' },
      { href: '/blog/signs-cat-is-bored', label: 'Signs your cat is bored' },
      { href: '/blog/signs-cat-is-bored#knocking-things-off-tables', label: 'Why cats knock things off tables' },
    ],
    faq: [
      {
        question: 'What is the fastest enrichment upgrade?',
        answer: 'A short structured play session before the evening meal is usually the highest impact change for indoor cats.',
      },
      {
        question: 'Do I need expensive gear to enrich an indoor cat?',
        answer: 'No. Many effective upgrades are routine changes, food puzzles, cardboard rotation, and better use of vertical space.',
      },
    ],
    orderedPosts: [
      'indoor-cat-enrichment-ideas',
      'best-interactive-cat-toys',
      'best-puzzle-feeders-cats',
      'best-cat-scratchers',
      'best-modern-cat-trees',
      'signs-cat-is-bored',
      'how-to-keep-cat-busy-while-at-work',
      'cat-wont-play-with-toys',
      'how-to-tire-out-a-cat',
      'cat-window-perch',
      'cat-wall-shelves-vs-cat-trees',
      'churu-vs-delectables',
      'silvervine-vs-catnip',
      'petlibro-vs-petsafe-automatic-feeder',
    ],
  },
  {
    slug: 'new-cat',
    title: 'New Cat',
    description: 'Everything you wish someone had told you in the first week.',
    metaDescription: 'New cat and kitten guides: what you need in the first week, how to set up your home, and which litter box to buy, from basics to Litter-Robot models.',
    intro:
      'The new cat section is built for the first days and weeks after bringing a cat home, with an emphasis on calm setup, fewer unnecessary purchases, and routines that reduce stress fast.',
    featured: '/blog/new-kitten-checklist',
    featuredTitle: 'The complete new kitten checklist',
    featuredLabel: 'Start with this checklist',
    nextReads: [
      { href: '/blog/indoor-cat-enrichment-ideas', label: 'Indoor cat enrichment ideas' },
    ],
    faq: [
      {
        question: 'What should I buy before bringing a kitten home?',
        answer: 'Focus on litter setup, the same food the kitten is already eating, water, a safe room, and a carrier before you buy extras.',
      },
      {
        question: 'What can wait until after the first week?',
        answer: 'Most optional accessories can wait until you have seen how your specific cat uses the space and what kinds of play or rest they prefer.',
      },
    ],
    orderedPosts: [
      'how-to-clean-a-litter-box',
      'new-kitten-checklist',
      'best-automatic-litter-box',
      'litter-robot-4-vs-5-vs-evo',
      'litter-robot-4-vs-petlibro-luma',
      'litter-robot-vs-neakasa-m1',
      'litter-robot-alternatives',
      'best-automatic-litter-box-multiple-cats',
      'best-litter-for-litter-robot',
      'really-great-cat-litter-review',
      'pretty-litter-vs-tidy-cats',
      'tuft-and-paw-cove-vs-cubby',
      'best-cat-litter',
      'worlds-best-cat-litter-review',
      'best-litter-box-furniture',
      'tuft-and-paw-review',
      'how-to-clean-litter-robot-4',
    ],
  },
  {
    slug: 'seasonal',
    title: 'Seasonal Care',
    description: 'Keeping your cat safe, cool, and healthy through the seasons.',
    metaDescription: 'Seasonal cat care: keep cats cool and hydrated in summer, warm in winter, safe from heatstroke and fleas, plus holiday safety and gift guides.',
    intro:
      'The seasonal section covers heat, hydration, parasites, warm-weather safety, and holiday buying guides: the practical care and shopping decisions that change with the calendar.',
    featured: '/blog/keep-cats-cool-without-ac',
    featuredTitle: 'How to keep cats cool without AC',
    featuredLabel: 'Start with this guide',
    nextReads: [
      { href: '/blog/best-gifts-for-cat-lovers', label: 'Best gifts for cat lovers 2026' },
      { href: '/blog/keep-cats-cool-without-ac#heatstroke', label: 'Heatstroke in cats: warning signs' },
      { href: '/blog/best-cat-water-fountains-cats-not-drinking-enough#reluctant-drinkers', label: 'How to get your cat to drink more water' },
      { href: '/blog/leaving-cat-alone-on-vacation', label: 'Leaving your cat alone on vacation' },
    ],
    faq: [
      {
        question: 'What temperature is too hot for a cat?',
        answer: 'Most cats are comfortable up to the mid-80s Fahrenheit, but sustained heat above 90 with high humidity raises the risk of heatstroke, especially for kittens, seniors, flat-faced breeds, and overweight cats.',
      },
      {
        question: 'Do indoor cats need summer-specific care?',
        answer: 'Yes. Even indoors, cats face heat in un-airconditioned rooms, lower water intake, heavier shedding, and open-window fall risks, all of which are simple to manage once you know what to watch for.',
      },
    ],
    orderedPosts: [
      'best-gifts-for-cat-lovers',
      'cat-advent-calendar',
      'cat-proof-christmas-tree',
      'cat-shedding-summer',
      'best-cat-water-fountains-cats-not-drinking-enough',
      'where-to-put-cat-water-fountain',
      'leaving-cat-alone-on-vacation',
      'cat-sensory-garden-summer',
      'best-cooling-products-for-cats',
      'keep-cats-cool-without-ac',
      'cat-water-play-cooling-games',
      'feliway-vs-comfort-zone',
      'best-heated-cat-beds-senior-cats',
      'self-warming-vs-heated-cat-bed',
    ],
  },
  {
    slug: 'health-safety',
    title: 'Health & Safety',
    description: 'Is it safe for cats? Plants, foods and essential oils, checked against official sources.',
    metaDescription: 'Is it safe for cats? Toxic and non-toxic houseplants, people foods and essential oils, with verdicts from ASPCA Animal Poison Control and vet sources.',
    intro:
      'Health and safety articles answer one question each: is this plant, food or essential oil safe for cats? Every verdict comes from the ASPCA Animal Poison Control Center plant database or another cited veterinary source, with the signs to watch for and what to do next.',
    featured: '/guides/is-it-safe-for-cats',
    featuredTitle: 'Is it safe for cats? The full list',
    featuredLabel: 'Start with the hub',
    nextReads: [
      { href: '/guides/is-it-safe-for-cats#holiday-plants', label: 'Holiday plants and cats' },
      { href: '/guides/is-it-safe-for-cats#lavender', label: 'Is lavender safe for cats?' },
      { href: '/blog/can-cats-eat-scrambled-eggs', label: 'Can cats eat scrambled eggs?' },
    ],
    faq: [
      {
        question: 'Who do I call if my cat ate something toxic?',
        answer: 'Call your veterinarian or the ASPCA Animal Poison Control Center at (888) 426-4435 right away. Pet Poison Helpline is another 24/7 option at (855) 764-7661. Both may charge a consultation fee.',
      },
      {
        question: 'Where do the safe and toxic verdicts come from?',
        answer: 'Plant verdicts come from the ASPCA toxic and non-toxic plant database. Food and essential-oil verdicts come from ASPCA Animal Poison Control, Pet Poison Helpline, VCA Animal Hospitals, the Merck Veterinary Manual and the Cornell Feline Health Center, linked on each page.',
      },
    ],
    orderedPosts: [
      'can-cats-eat-scrambled-eggs',
    ],
  },
];

export const clusterConfigBySlug = Object.fromEntries(
  clusterConfigs.map((cluster) => [cluster.slug, cluster]),
) as Record<ClusterSlug, ClusterConfig>;

/**
 * Hand-picked topic links for articles that already have "Read next" picks and in-text links.
 * They replace the full cluster list, the previous/next links and the "Related comparisons" block.
 */
export const clusterPicksBySlug: Record<string, string[]> = {
  'best-automatic-litter-box-multiple-cats': ['litter-robot-4-vs-5-vs-evo', 'best-litter-for-litter-robot'],
  'litter-robot-alternatives': ['litter-robot-4-vs-petlibro-luma', 'litter-robot-4-review'],
  'litter-robot-4-vs-5-vs-evo': ['litter-robot-4-review', 'best-litter-for-litter-robot'],
  'litter-robot-4-vs-petlibro-luma': ['litter-robot-alternatives', 'best-automatic-litter-box-multiple-cats'],
  'litter-robot-vs-neakasa-m1': ['litter-robot-4-vs-petlibro-luma', 'litter-robot-4-review'],
  'litter-robot-4-review': ['litter-robot-4-vs-petlibro-luma', 'best-litter-for-litter-robot'],
  'best-automatic-cat-feeders': ['best-interactive-cat-toys', 'best-automatic-litter-box'],
  'best-gifts-for-cat-lovers': ['best-modern-cat-trees', 'best-cat-water-fountains-cats-not-drinking-enough'],
  'best-wet-cat-food': [],
  'best-cat-brushes-for-shedding': ['best-cat-beds', 'best-cat-scratchers'],
  'best-cat-cameras': ['best-interactive-cat-toys', 'best-cat-water-fountains-cats-not-drinking-enough'],
  'litter-genie-refill-compatibility': ['best-automatic-litter-box', 'best-litter-box-for-cats-that-pee-high'],
  'churu-vs-delectables': ['best-puzzle-feeders-cats', 'best-cat-water-fountains-cats-not-drinking-enough'],
  'tuft-and-paw-review': ['best-litter-box-furniture', 'cat-window-perch'],
  'best-cat-wheel': ['cat-wall-shelves-vs-cat-trees', 'best-catio-outdoor-cat-enclosures'],
};

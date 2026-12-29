// Titles and paragraphs are Matthew Flavin's own, word for word, from flavinlab.io/research
// (read 2026-12-29). Labels, hints and the graph follow the paper, doi.org/10.1038/s41586-024-08155-9.
export const STATES = [
  {
    id: 'intro',
    tab: 'Intro',
    title: 'Multisensory Haptic Engagement',
    text: 'Just as our eyes can combine red, green, and blue hues to produce color vision, our skin can perceive physical contact through the coordination of multiple discrete receptors. We have demonstrated a small-scale transducer capable of selectively engaging independent classes of mechanoreceptors. Untethered arrays of these transducers connect wirelessly to LiDAR as the basis for a visual sensory substitution system.',
    hint: 'Drag to turn the hand. {Click} the device to look inside.',
  },
  {
    id: 'design',
    tab: 'Design',
    title: 'Leveraging the Skin as a Mechanical Element',
    text: 'Most people are familiar with vibration actuators, which can be found in video game controllers and smartphones. Along with vibration, our approach can deliver skin indentation and twisting. By analogy, this is like going from black-and-white to color TV.',
    hint: '{Click} a part to single it out. Drag to turn.',
  },
  {
    id: 'mechanism',
    tab: 'Mechanism',
    title: 'Large Forces and Multiple Sensations',
    text: 'Current haptic technologies capable of delivering sensations of pressing and twisting are bulky or tethered to large external power supplies. We solve this problem with a bistable mechanism that recovers energy stored in skin, rather than fighting against it. Along with the skin’s natural bioelasticity, bistable operation is enabled through the use of materials with special magnetic and mechanical properties.',
    hint: 'You can also drag the rod down with {pointer}.',
  },
  {
    id: 'layout',
    tab: 'Layout',
    title: 'Spatially Resolved Patterns of Multimodal Stimuli',
    text: 'Multiple transducers integrate into flexible arrays capable of rendering complex spatial patterns across the skin. An embedded processor controls all communications on the array, and it controls all wireless communications with external sensors. A compact, internal battery powers the entire array for hours of continuous operation. This scalable architecture enables applications ranging from sensory substitution for the visually impaired to immersive virtual reality interfaces.',
    hint: '{Click} any unit to press it. Drag to turn.',
  },
  {
    id: 'use',
    tab: 'Utilization',
    title: 'Sensory Substitution and Augmentation',
    text: 'User studies demonstrate the transducer’s ability to create distinguishable tactile sensations with high spatial and temporal resolution. Participants successfully identified complex patterns rendered by the haptic array with over 95% accuracy after minimal training. The device’s energy-efficient operation allows for extended use without discomfort or skin irritation. This technology opens new possibilities for human-machine interfaces, sensory augmentation, and medical applications requiring precise tactile feedback.',
    hint: '{Click} a window: an object comes through it, and the array answers on the skin.',
  },
];

export const LABELS = {
  design: [
    { part: 'diaphragm', at: [0, 6.6, 0], r: 2.8, side: 1, name: 'Diaphragm', note: 'Magnetic elastomer' },
    { part: 'armature', at: [0, 4.2, 0], r: 2.05, side: -1, name: 'Permanent magnet', note: 'Neodymium' },
    { part: 'armature', at: [0, -0.6, 0], r: 0.78, side: 1, name: 'Rod', note: 'Titanium, 1.57 mm' },
    { part: 'coil', at: [0, 2, 0], r: 3.02, side: -1, name: 'Coil', note: 'Copper' },
    { part: 'core', at: [0, 2.2, 0], r: 3.65, side: 1, name: 'Core', note: 'Iron–cobalt' },
    { part: 'harness', at: [0, 0.8, 0], r: 4.75, side: -1, name: 'Harness', note: 'Locks onto the adhesive layer' },
  ],
};

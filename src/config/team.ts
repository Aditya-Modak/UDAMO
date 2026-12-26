export interface TeamMember {
  id: string;
  name: string;
  role: string;
  photoUrl: string;
  photoAlt: string;
  bio?: string;
  education?: string;
  location?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  github?: string;
  linkedin?: string;
  instagram?: string;
}

export const TEAM_CONTACT = {
  /** Optional public support email to display on Contact Us (leave blank to keep private) */
  email: '',
  /** Optional mobile number for direct phone call (e.g. "+91 98765 43210") */
  phoneDisplay: '',
  /** Optional digits-only WhatsApp number with country code (e.g. "919876543210") */
  whatsappDigits: '',
} as const;

export const TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'aditya-modak',
    name: 'Aditya Modak',
    role: 'Co-Creator · UDAMO',
    photoUrl: '/assets/aistudio/aditya-modak-clean.jpg',
    photoAlt: 'Aditya Modak wearing a black shirt and sunglasses',
  },
  {
    id: 'udit-jaiswal',
    name: 'Udit Jaiswal',
    role: 'Co-Creator · UDAMO',
    photoUrl: '/assets/aistudio/udit-jaiswal-v2.jpg',
    photoAlt: 'Udit Jaiswal smiling in a light striped shirt',
  },
];

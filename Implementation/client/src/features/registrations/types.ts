// ── F-6: Event Registration — Client Types ────────────────────────────────────

export type MemberStatus      = 'invited' | 'confirmed' | 'declined';
export type RegistrationType  = 'individual' | 'team' | 'tracking';
export type RegistrationStatus = 'draft' | 'submitted' | 'withdrawn' | 'locked';

export interface Member {
  userId:      string;
  name:        string;
  gender?:     string | null;
  status:      MemberStatus;
  respondedAt?: string;
}

export interface Registration {
  id:             string;
  eventId:        string;
  type:           RegistrationType;
  status:         RegistrationStatus;
  teamName?:      string;
  leader:         { id: string; name: string };
  members:        Member[];
  externalRegId?: string;
  submittedAt?:   string;
  createdAt:      string;
}

// ── Input shapes ──────────────────────────────────────────────────────────────

export interface CreateRegistrationInput {
  type:           RegistrationType;
  teamName?:      string;
  memberUserIds?: string[];
  externalRegId?: string;
}

export interface UpdateRegistrationInput {
  action:         'submit' | 'withdraw' | 'edit';
  teamName?:      string;
  memberUserIds?: string[];
}

export interface MemberRespondInput {
  action: 'confirm' | 'decline';
}

export interface CreateTrackingInput {
  externalRegId?: string;
}

// ── Paginated response ────────────────────────────────────────────────────────

export interface RegistrationPage {
  items:       Registration[];
  nextCursor?: string;
  hasMore:     boolean;
}

// ── My Registrations Hub ──────────────────────────────────────────────────────

export interface HubEventRef {
  id:               string;
  title:            string;
  type:             string;
  status:           string;
  deadline?:        string;
  eventDate?:       string;
  teamSize?:        { min: number; max: number };
  registrationMode?: string;
  organizer?:       string;
  bannerImageUrl?:  string;
}

export interface MyHubRegistration {
  id:             string;
  type:           RegistrationType;
  status:         RegistrationStatus;
  teamName?:      string;
  externalRegId?: string;
  submittedAt?:   string;
  createdAt:      string;
  updatedAt:      string;
  leader:         { id: string; name: string };
  members:        Member[];
  event:          HubEventRef;
}

export interface MyHubTeamPost {
  id:          string;
  title:       string;
  description: string;
  rolesNeeded: string[];
  spotsTotal:  number;
  spotsLeft:   number;
  status:      string;
  createdAt:   string;
  event: {
    id:        string;
    title:     string;
    type:      string;
    status:    string;
    deadline?: string;
  };
}

export interface MyHubLookingFlag {
  id:        string;
  note?:     string;
  createdAt: string;
  event: {
    id:        string;
    title:     string;
    type:      string;
    status:    string;
    deadline?: string;
  };
}

export interface MyRegistrationsHub {
  registrations: MyHubRegistration[];
  teamPosts:     MyHubTeamPost[];
  lookingFlags:  MyHubLookingFlag[];
}

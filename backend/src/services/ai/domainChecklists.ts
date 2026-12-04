// Domain checklists — decision areas, not mandatory features
// SPEC §5: checklist items are gaps, not confirmed scope

export interface ChecklistItem {
  key: string;
  area: string;
  question: string;
}

export interface DomainChecklist {
  category: string;
  items: ChecklistItem[];
}

export const DOMAIN_CHECKLISTS: Record<string, DomainChecklist> = {
  'E-commerce': {
    category: 'E-commerce',
    items: [
      { key: 'payment-provider', area: 'Payment', question: 'Which payment provider(s) will be used?' },
      { key: 'product-catalogue', area: 'Product Management', question: 'How will products be managed and organised?' },
      { key: 'shipping', area: 'Shipping', question: 'What shipping methods and carriers are required?' },
      { key: 'returns', area: 'Returns & Refunds', question: 'What is the returns and refund policy?' },
      { key: 'inventory', area: 'Inventory', question: 'Is inventory tracking required?' },
      { key: 'customer-accounts', area: 'Customer Accounts', question: 'Will customers have accounts or guest checkout?' },
      { key: 'tax', area: 'Tax & Compliance', question: 'What tax rules and jurisdictions apply?' },
      { key: 'currency', area: 'Currency', question: 'What currencies will be supported?' },
    ],
  },
  'Portfolio website': {
    category: 'Portfolio website',
    items: [
      { key: 'page-structure', area: 'Pages', question: 'Which pages are required (home, about, work, contact)?' },
      { key: 'project-content', area: 'Content', question: 'Who will provide and maintain project content?' },
      { key: 'contact', area: 'Contact', question: 'How should visitors contact the owner (form, email, social)?' },
      { key: 'hosting', area: 'Hosting & Ownership', question: 'Who will host the site and own the domain?' },
      { key: 'cms', area: 'Content Management', question: 'Is a CMS needed to update content without code?' },
      { key: 'seo', area: 'SEO', question: 'What SEO requirements exist?' },
    ],
  },
  'SaaS': {
    category: 'SaaS',
    items: [
      { key: 'user-roles', area: 'User Roles', question: 'What user roles and permission levels are required?' },
      { key: 'authentication', area: 'Authentication', question: 'What authentication methods are needed (email, SSO, MFA)?' },
      { key: 'subscriptions', area: 'Subscriptions & Billing', question: 'What pricing model and billing system will be used?' },
      { key: 'data-handling', area: 'Data & Privacy', question: 'What data handling and privacy regulations apply (GDPR, etc.)?' },
      { key: 'integrations', area: 'Integrations', question: 'Which third-party services must the product integrate with?' },
      { key: 'multi-tenancy', area: 'Multi-tenancy', question: 'Will multiple organisations share the same instance?' },
      { key: 'api-access', area: 'API', question: 'Will an external API be provided to customers?' },
      { key: 'sla', area: 'Uptime & SLA', question: 'What uptime guarantees or SLAs are required?' },
    ],
  },
  'Mobile app': {
    category: 'Mobile app',
    items: [
      { key: 'platforms', area: 'Platforms', question: 'Which platforms are required (iOS, Android, both)?' },
      { key: 'permissions', area: 'Device Permissions', question: 'What device permissions are needed (camera, location, etc.)?' },
      { key: 'offline', area: 'Offline', question: 'Must the app work offline or in low-connectivity conditions?' },
      { key: 'store-release', area: 'App Store Release', question: 'Who owns the app store accounts and handles submissions?' },
      { key: 'push-notifications', area: 'Notifications', question: 'Are push notifications required?' },
    ],
  },
  'API': {
    category: 'API',
    items: [
      { key: 'endpoints', area: 'Endpoints', question: 'Which endpoints and operations are required?' },
      { key: 'auth', area: 'Authentication', question: 'How will API consumers authenticate (API key, OAuth, JWT)?' },
      { key: 'rate-limits', area: 'Rate Limiting', question: 'What rate limits and quotas should apply?' },
      { key: 'contracts', area: 'Data Contracts', question: 'What data formats and versioning strategy will be used?' },
      { key: 'docs', area: 'Documentation', question: 'Who will maintain API documentation?' },
      { key: 'availability', area: 'Availability', question: 'What availability and reliability requirements exist?' },
    ],
  },
};

export function getChecklistForCategory(category: string): ChecklistItem[] {
  const checklist = DOMAIN_CHECKLISTS[category];
  return checklist?.items ?? [];
}

export function getAvailableCategories(): string[] {
  return [
    'E-commerce',
    'Portfolio website',
    'SaaS',
    'Mobile app',
    'API',
    'Corporate website',
    'Marketplace',
    'Dashboard/Analytics tool',
    'Internal tool',
    'Other',
  ];
}

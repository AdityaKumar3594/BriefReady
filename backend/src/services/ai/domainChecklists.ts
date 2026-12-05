// Domain checklists — decision areas, not mandatory features
// SPEC §5: checklist items represent gaps to investigate, not confirmed scope
// Phase 3: expanded to 7 full domains with stable keys, descriptions, and default priorities

export type ChecklistPriority = 'blocker' | 'important' | 'optional';
export type CompletenessStatus = 'satisfied' | 'mentioned_unclear' | 'in_conflict' | 'missing' | 'not_applicable';

export interface ChecklistItem {
  key: string;           // stable identifier used for deduplication
  area: string;          // display area name
  question: string;      // AI-facing prompt to include in analysis
  description: string;   // human-facing explanation of what to look for
  whyItMatters: string;  // why this decision affects delivery
  defaultPriority: ChecklistPriority;
}

export interface DomainChecklist {
  category: string;
  items: ChecklistItem[];
}

export const DOMAIN_CHECKLISTS: Record<string, DomainChecklist> = {
  'E-commerce': {
    category: 'E-commerce',
    items: [
      {
        key: 'payment-provider',
        area: 'Payment',
        question: 'Which payment provider(s) will be used?',
        description: 'The payment gateway integration (e.g. Razorpay, Stripe, PayPal) affects checkout flow, compliance, and development effort.',
        whyItMatters: 'Payment provider determines integration complexity, transaction fees, and geographic availability. Must be decided before checkout development begins.',
        defaultPriority: 'blocker',
      },
      {
        key: 'product-catalogue',
        area: 'Product Management',
        question: 'How will products be managed and organised? Is an admin dashboard required?',
        description: 'Whether products are managed via a custom admin dashboard, a headless CMS, or a third-party platform.',
        whyItMatters: 'Affects architecture choice and development scope significantly.',
        defaultPriority: 'blocker',
      },
      {
        key: 'shipping',
        area: 'Shipping',
        question: 'What shipping methods and carriers are required?',
        description: 'The shipping providers, methods (flat rate, weight-based, free), and any third-party shipping API integrations.',
        whyItMatters: 'Shipping integration affects checkout complexity and order fulfilment workflow.',
        defaultPriority: 'important',
      },
      {
        key: 'returns',
        area: 'Returns & Refunds',
        question: 'What is the returns and refund policy?',
        description: 'Whether and how customers can return products and receive refunds.',
        whyItMatters: 'Refund policy affects checkout flow, customer account features, and legal compliance.',
        defaultPriority: 'important',
      },
      {
        key: 'inventory',
        area: 'Inventory',
        question: 'Is inventory tracking required? Should stock levels affect product availability?',
        description: 'Whether the system tracks stock levels and prevents out-of-stock purchases.',
        whyItMatters: 'Inventory tracking adds significant backend complexity and must be scoped explicitly.',
        defaultPriority: 'important',
      },
      {
        key: 'customer-accounts',
        area: 'Customer Accounts',
        question: 'Will customers have accounts or guest checkout?',
        description: 'Whether customers must register to purchase, can use guest checkout, or both.',
        whyItMatters: 'Determines authentication complexity and order history features.',
        defaultPriority: 'important',
      },
      {
        key: 'tax',
        area: 'Tax & Compliance',
        question: 'What tax rules and jurisdictions apply?',
        description: 'Whether GST, VAT, or other taxes apply, and whether tax calculation is automatic or manual.',
        whyItMatters: 'Tax requirements affect checkout calculations and legal compliance.',
        defaultPriority: 'important',
      },
      {
        key: 'currency',
        area: 'Currency',
        question: 'What currencies will be supported?',
        description: 'Whether the store operates in a single currency or supports multiple.',
        whyItMatters: 'Multi-currency support requires exchange rate handling and complicates pricing.',
        defaultPriority: 'optional',
      },
      {
        key: 'order-management',
        area: 'Order Management',
        question: 'How will orders be managed and fulfilled? Is an order management system needed?',
        description: 'Whether orders flow to a third-party system, a custom admin view, or manual processes.',
        whyItMatters: 'Order management determines post-purchase workflow complexity.',
        defaultPriority: 'important',
      },
      {
        key: 'delivery-schedule',
        area: 'Delivery Schedule',
        question: 'What is the expected launch date for the store?',
        description: 'The confirmed go-live date and any phased rollout plan.',
        whyItMatters: 'Launch date drives sprint planning and determines which features can be delivered in the MVP.',
        defaultPriority: 'blocker',
      },
    ],
  },

  'Website': {
    category: 'Website',
    items: [
      {
        key: 'page-structure',
        area: 'Pages',
        question: 'Which pages are required and what is their purpose?',
        description: 'The number and names of pages to be built (Home, About, Services, Contact, etc.).',
        whyItMatters: 'Page count directly affects scope and pricing. Each page requires design, content, and development effort.',
        defaultPriority: 'blocker',
      },
      {
        key: 'design-direction',
        area: 'Design Direction',
        question: 'What visual style, brand guidelines, or design references apply?',
        description: 'Whether brand guidelines, design mockups, or reference sites exist to guide visual design.',
        whyItMatters: 'Without a clear design direction, the design phase cannot start and scope will be unclear.',
        defaultPriority: 'important',
      },
      {
        key: 'content-ownership',
        area: 'Content Ownership',
        question: 'Who will provide and maintain website content (copy, images, video)?',
        description: 'Whether the client or the agency provides copywriting, photography, and media.',
        whyItMatters: 'Content provision delays are the most common cause of project overruns.',
        defaultPriority: 'blocker',
      },
      {
        key: 'hosting',
        area: 'Hosting',
        question: 'Who will host the website and manage the domain?',
        description: 'The hosting provider, domain registrar, and who manages renewals.',
        whyItMatters: 'Hosting affects deployment pipeline and ongoing maintenance costs.',
        defaultPriority: 'important',
      },
      {
        key: 'cms',
        area: 'Content Management',
        question: 'Is a CMS required so the client can update content without developer involvement?',
        description: 'Whether a content management system (WordPress, Sanity, etc.) is needed.',
        whyItMatters: 'A CMS adds significant development effort and must be scoped explicitly.',
        defaultPriority: 'important',
      },
      {
        key: 'delivery-date',
        area: 'Delivery Date',
        question: 'What is the agreed launch or delivery date?',
        description: 'The expected date the website will go live.',
        whyItMatters: 'Without a confirmed delivery date, planning and resource allocation are impossible.',
        defaultPriority: 'blocker',
      },
      {
        key: 'acceptance-criteria',
        area: 'Acceptance Criteria',
        question: 'What criteria will the client use to sign off the finished website?',
        description: 'The conditions under which the client accepts delivery.',
        whyItMatters: 'Undefined acceptance criteria are a leading cause of scope disputes and unpaid final invoices.',
        defaultPriority: 'important',
      },
    ],
  },

  'Portfolio website': {
    category: 'Portfolio website',
    items: [
      {
        key: 'page-structure',
        area: 'Pages',
        question: 'Which pages are required (home, about, work, contact)?',
        description: 'The pages to be built and their purpose.',
        whyItMatters: 'Page count drives scope and timeline.',
        defaultPriority: 'blocker',
      },
      {
        key: 'project-content',
        area: 'Content',
        question: 'Who will provide and maintain project content (case studies, images, copy)?',
        description: 'Whether the owner provides content or a copywriter is needed.',
        whyItMatters: 'Content delivery is the most common blocker for portfolio launches.',
        defaultPriority: 'important',
      },
      {
        key: 'contact',
        area: 'Contact',
        question: 'How should visitors contact the owner (contact form, email link, social media)?',
        description: 'The contact mechanism required.',
        whyItMatters: 'Contact forms require backend handling or a third-party service.',
        defaultPriority: 'important',
      },
      {
        key: 'hosting',
        area: 'Hosting & Ownership',
        question: 'Who will host the site and own the domain?',
        description: 'The hosting provider and domain ownership.',
        whyItMatters: 'Hosting decisions affect deployment pipeline.',
        defaultPriority: 'important',
      },
      {
        key: 'cms',
        area: 'Content Management',
        question: 'Is a CMS needed to update content without code changes?',
        description: 'Whether the owner needs to update case studies independently.',
        whyItMatters: 'A CMS adds development effort but reduces future maintenance dependency.',
        defaultPriority: 'optional',
      },
      {
        key: 'seo',
        area: 'SEO',
        question: 'What SEO requirements exist? Are there target keywords or analytics requirements?',
        description: 'Whether search optimisation or analytics tracking is required.',
        whyItMatters: 'SEO requirements affect page structure and metadata implementation.',
        defaultPriority: 'optional',
      },
    ],
  },

  'SaaS': {
    category: 'SaaS',
    items: [
      {
        key: 'authentication',
        area: 'Authentication',
        question: 'What authentication methods are needed (email/password, SSO, MFA)?',
        description: 'How users will log in and what security controls apply.',
        whyItMatters: 'Authentication architecture affects security posture and integration complexity.',
        defaultPriority: 'blocker',
      },
      {
        key: 'user-roles',
        area: 'User Roles',
        question: 'What user roles and permission levels are required?',
        description: 'Whether the product has distinct roles (admin, user, viewer) with different capabilities.',
        whyItMatters: 'Role-based access control affects data models and UI complexity.',
        defaultPriority: 'blocker',
      },
      {
        key: 'subscriptions',
        area: 'Subscriptions & Billing',
        question: 'What pricing model and billing system will be used?',
        description: 'Whether the product uses a subscription (monthly/annual), usage-based, or one-time pricing model.',
        whyItMatters: 'Billing integration is a significant engineering effort and must be scoped early.',
        defaultPriority: 'blocker',
      },
      {
        key: 'data-handling',
        area: 'Data & Privacy',
        question: 'What data handling and privacy regulations apply (GDPR, HIPAA, etc.)?',
        description: 'The legal and compliance framework governing user data.',
        whyItMatters: 'Compliance requirements affect data storage, audit logging, and deletion workflows.',
        defaultPriority: 'important',
      },
      {
        key: 'multi-tenancy',
        area: 'Multi-tenancy',
        question: 'Will multiple organisations share the same instance, or is data isolated per tenant?',
        description: 'Whether the architecture is multi-tenant or single-tenant.',
        whyItMatters: 'Multi-tenancy affects database schema, isolation, and security design significantly.',
        defaultPriority: 'blocker',
      },
      {
        key: 'integrations',
        area: 'Integrations',
        question: 'Which third-party services must the product integrate with?',
        description: 'External APIs, data sources, or tools the product must connect to.',
        whyItMatters: 'Third-party integrations affect timeline and have external dependencies.',
        defaultPriority: 'important',
      },
      {
        key: 'api-access',
        area: 'API',
        question: 'Will an external API be provided to customers?',
        description: 'Whether the product exposes a public API for customer integrations.',
        whyItMatters: 'A customer-facing API requires versioning, documentation, and rate limiting.',
        defaultPriority: 'optional',
      },
      {
        key: 'sla',
        area: 'Uptime & SLA',
        question: 'What uptime guarantees or SLA commitments are required?',
        description: 'The reliability and availability expectations.',
        whyItMatters: 'SLA commitments affect infrastructure architecture and on-call requirements.',
        defaultPriority: 'important',
      },
      {
        key: 'deployment',
        area: 'Deployment',
        question: 'What are the deployment and hosting expectations (cloud provider, region, self-hosted)?',
        description: 'Where and how the product will be deployed.',
        whyItMatters: 'Deployment choices affect infrastructure cost and compliance.',
        defaultPriority: 'important',
      },
    ],
  },

  'Mobile app': {
    category: 'Mobile app',
    items: [
      {
        key: 'platforms',
        area: 'Platforms',
        question: 'Which platforms are required (iOS, Android, or both)?',
        description: 'Whether the app targets iOS, Android, or both platforms.',
        whyItMatters: 'Supporting both platforms approximately doubles development effort unless a cross-platform framework is used.',
        defaultPriority: 'blocker',
      },
      {
        key: 'permissions',
        area: 'Device Permissions',
        question: 'What device permissions are needed (camera, location, push notifications, contacts)?',
        description: 'The device capabilities the app requires.',
        whyItMatters: 'Device permissions affect store submission requirements and user privacy disclosures.',
        defaultPriority: 'important',
      },
      {
        key: 'offline',
        area: 'Offline Mode',
        question: 'Must the app work offline or in low-connectivity conditions?',
        description: 'Whether the app needs to function without network access.',
        whyItMatters: 'Offline support requires local data storage and sync logic, adding significant complexity.',
        defaultPriority: 'important',
      },
      {
        key: 'store-release',
        area: 'App Store Release',
        question: 'Who owns the developer accounts and handles app store submission?',
        description: 'Whether the client has Apple Developer and Google Play accounts.',
        whyItMatters: 'App store accounts take time to set up and must be ready before release.',
        defaultPriority: 'important',
      },
      {
        key: 'push-notifications',
        area: 'Push Notifications',
        question: 'Are push notifications required? What types of notifications are needed?',
        description: 'Whether the app sends push notifications and for what events.',
        whyItMatters: 'Push notifications require a notification service integration and device permission handling.',
        defaultPriority: 'optional',
      },
      {
        key: 'backend-api',
        area: 'Backend / API',
        question: 'Is a backend API required or will the app connect to an existing service?',
        description: 'Whether the app requires a new API backend.',
        whyItMatters: 'Backend development doubles the scope if not already in place.',
        defaultPriority: 'blocker',
      },
    ],
  },

  'API': {
    category: 'API',
    items: [
      {
        key: 'endpoints',
        area: 'Endpoints',
        question: 'Which endpoints and operations are required?',
        description: 'The specific API resources and HTTP methods to be built.',
        whyItMatters: 'Without a defined endpoint list, scope estimation is impossible.',
        defaultPriority: 'blocker',
      },
      {
        key: 'auth',
        area: 'Authentication',
        question: 'How will API consumers authenticate (API key, OAuth 2.0, JWT, mTLS)?',
        description: 'The authentication mechanism for API clients.',
        whyItMatters: 'Authentication affects security design and consumer onboarding complexity.',
        defaultPriority: 'blocker',
      },
      {
        key: 'rate-limits',
        area: 'Rate Limiting',
        question: 'What rate limits and quotas should apply per consumer?',
        description: 'Whether rate limiting is required and what thresholds apply.',
        whyItMatters: 'Rate limiting protects against abuse and affects infrastructure sizing.',
        defaultPriority: 'important',
      },
      {
        key: 'contracts',
        area: 'Data Contracts',
        question: 'What data formats (JSON, XML) and versioning strategy will be used?',
        description: 'The API data format, schema, and version management approach.',
        whyItMatters: 'API versioning strategy affects long-term maintenance and consumer migration.',
        defaultPriority: 'important',
      },
      {
        key: 'docs',
        area: 'Documentation',
        question: 'Who will maintain API documentation? Is an OpenAPI spec required?',
        description: 'Whether formal API documentation is a deliverable.',
        whyItMatters: 'Documentation is a deliverable that requires explicit scoping.',
        defaultPriority: 'important',
      },
      {
        key: 'availability',
        area: 'Availability',
        question: 'What availability and reliability requirements apply?',
        description: 'The expected uptime and latency requirements.',
        whyItMatters: 'Reliability requirements affect infrastructure architecture and cost.',
        defaultPriority: 'important',
      },
    ],
  },

  'Custom software': {
    category: 'Custom software',
    items: [
      {
        key: 'user-types',
        area: 'User Types',
        question: 'Who are the users and what are their distinct workflows?',
        description: 'The different user personas and how they interact with the system.',
        whyItMatters: 'Different user workflows drive most of the feature scope.',
        defaultPriority: 'blocker',
      },
      {
        key: 'integrations',
        area: 'Integrations',
        question: 'Which existing systems must this software integrate with?',
        description: 'Internal systems, databases, or third-party services that must be connected.',
        whyItMatters: 'Integrations are often the most time-consuming part of custom software projects.',
        defaultPriority: 'blocker',
      },
      {
        key: 'data-migration',
        area: 'Data Migration',
        question: 'Is data migration from an existing system required?',
        description: 'Whether historical data must be imported into the new system.',
        whyItMatters: 'Data migration is a significant effort often underestimated in scoping.',
        defaultPriority: 'important',
      },
      {
        key: 'hosting',
        area: 'Hosting & Deployment',
        question: 'Where will the software be hosted (cloud, on-premises, client infrastructure)?',
        description: 'The deployment environment and infrastructure requirements.',
        whyItMatters: 'Hosting decisions affect architecture, security, and compliance requirements.',
        defaultPriority: 'important',
      },
      {
        key: 'training',
        area: 'Training & Handover',
        question: 'Is user training or documentation a deliverable?',
        description: 'Whether onboarding materials, training sessions, or user manuals are in scope.',
        whyItMatters: 'Training and documentation are often missed from initial scoping.',
        defaultPriority: 'optional',
      },
      {
        key: 'delivery-date',
        area: 'Delivery Date',
        question: 'What is the agreed delivery date or phased milestone schedule?',
        description: 'The confirmed project timeline.',
        whyItMatters: 'Without a confirmed timeline, sprint planning and resource allocation are impossible.',
        defaultPriority: 'blocker',
      },
    ],
  },
};

// Add aliases so category matching is flexible
DOMAIN_CHECKLISTS['website'] = DOMAIN_CHECKLISTS['Website'];
DOMAIN_CHECKLISTS['saas'] = DOMAIN_CHECKLISTS['SaaS'];
DOMAIN_CHECKLISTS['ecommerce'] = DOMAIN_CHECKLISTS['E-commerce'];
DOMAIN_CHECKLISTS['portfolio'] = DOMAIN_CHECKLISTS['Portfolio website'];
DOMAIN_CHECKLISTS['mobile app'] = DOMAIN_CHECKLISTS['Mobile app'];

// ─── Additional category checklists ─────────────────────────────────────────

DOMAIN_CHECKLISTS['Corporate website'] = {
  category: 'Corporate website',
  items: [
    {
      key: 'page-structure',
      area: 'Pages',
      question: 'Which pages are required (home, about, services, careers, news, contact)?',
      description: 'The required pages and their purpose for a corporate presence.',
      whyItMatters: 'Page count drives design and development scope.',
      defaultPriority: 'blocker',
    },
    {
      key: 'content-ownership',
      area: 'Content Ownership',
      question: 'Who will provide and maintain the website content?',
      description: 'Whether the client provides copy and imagery or the agency does.',
      whyItMatters: 'Content delivery is the most common blocker for launches.',
      defaultPriority: 'blocker',
    },
    {
      key: 'design-direction',
      area: 'Design & Branding',
      question: 'Are brand guidelines, existing visual assets, or design references available?',
      description: 'Whether a brand style guide, logo files, and colour palette are provided.',
      whyItMatters: 'Without brand assets the design phase cannot start.',
      defaultPriority: 'blocker',
    },
    {
      key: 'cms',
      area: 'Content Management',
      question: 'Is a CMS required for the marketing team to update content?',
      description: 'Whether non-technical staff must be able to edit content.',
      whyItMatters: 'A CMS adds development effort but reduces future reliance on the agency.',
      defaultPriority: 'important',
    },
    {
      key: 'multilingual',
      area: 'Languages',
      question: 'Is the site required in multiple languages?',
      description: 'Whether i18n support and translation workflows are needed.',
      whyItMatters: 'Multilingual support affects architecture and content workflow significantly.',
      defaultPriority: 'important',
    },
    {
      key: 'hosting',
      area: 'Hosting',
      question: 'Who will host the site and manage the domain?',
      description: 'Hosting provider and domain management responsibility.',
      whyItMatters: 'Hosting affects the deployment pipeline and ongoing costs.',
      defaultPriority: 'important',
    },
    {
      key: 'delivery-date',
      area: 'Delivery Date',
      question: 'What is the target launch date?',
      description: 'The go-live date and any event or announcement it must align with.',
      whyItMatters: 'Hard deadlines (product launches, events) affect what can be delivered in time.',
      defaultPriority: 'blocker',
    },
  ],
};

DOMAIN_CHECKLISTS['Marketplace'] = {
  category: 'Marketplace',
  items: [
    {
      key: 'marketplace-sides',
      area: 'Marketplace Sides',
      question: 'Who are the buyers and sellers and what are their distinct workflows?',
      description: 'Whether the marketplace is B2B, B2C, C2C, and what flows each side has.',
      whyItMatters: 'Multi-sided marketplaces have significantly more complexity than single-sided platforms.',
      defaultPriority: 'blocker',
    },
    {
      key: 'payment-flow',
      area: 'Payment & Payouts',
      question: 'How will payments flow from buyers to sellers? What payment provider will be used?',
      description: 'The payment gateway, payout schedule, and platform fee structure.',
      whyItMatters: 'Marketplace payment flows are complex and must be designed before development begins.',
      defaultPriority: 'blocker',
    },
    {
      key: 'listing-management',
      area: 'Listing Management',
      question: 'How will sellers list products or services? Is moderation required?',
      description: 'The listing creation flow and any approval or quality moderation process.',
      whyItMatters: 'Moderation workflows add significant operational and development complexity.',
      defaultPriority: 'blocker',
    },
    {
      key: 'trust-safety',
      area: 'Trust & Safety',
      question: 'What review, rating, dispute, and fraud prevention mechanisms are needed?',
      description: 'How trust is established between parties and how disputes are handled.',
      whyItMatters: 'Trust and safety systems are non-trivial and affect long-term platform viability.',
      defaultPriority: 'important',
    },
    {
      key: 'platform-fee',
      area: 'Platform Fee',
      question: 'What fee does the platform take per transaction and how is it collected?',
      description: 'The commercial model for the marketplace operator.',
      whyItMatters: 'Fee collection requires payment-flow design and affects tax compliance.',
      defaultPriority: 'blocker',
    },
    {
      key: 'delivery-schedule',
      area: 'Launch Date',
      question: 'What is the target launch date?',
      description: 'The go-live date and minimum viable feature set.',
      whyItMatters: 'Marketplace launches often depend on having both sides active simultaneously.',
      defaultPriority: 'important',
    },
  ],
};

DOMAIN_CHECKLISTS['Dashboard/Analytics tool'] = {
  category: 'Dashboard/Analytics tool',
  items: [
    {
      key: 'data-sources',
      area: 'Data Sources',
      question: 'What data sources will the dashboard connect to?',
      description: 'The databases, APIs, or data warehouses that supply the dashboard data.',
      whyItMatters: 'Data source connectivity and schema design drives most of the backend complexity.',
      defaultPriority: 'blocker',
    },
    {
      key: 'refresh-rate',
      area: 'Data Refresh Rate',
      question: 'How frequently must the dashboard data refresh (real-time, hourly, daily)?',
      description: 'The required data freshness and update frequency.',
      whyItMatters: 'Real-time dashboards require streaming infrastructure; batch is simpler but less current.',
      defaultPriority: 'blocker',
    },
    {
      key: 'metrics',
      area: 'Key Metrics',
      question: 'Which specific metrics, KPIs, and charts are required?',
      description: 'The list of metrics, visualisation types, and calculations needed.',
      whyItMatters: 'Without a defined metric list, no scope estimate is possible.',
      defaultPriority: 'blocker',
    },
    {
      key: 'access-control',
      area: 'Access Control',
      question: 'Which users can see which data? Are there row-level permissions?',
      description: 'Whether different users see different subsets of the data.',
      whyItMatters: 'Row-level security is a significant engineering effort.',
      defaultPriority: 'important',
    },
    {
      key: 'export',
      area: 'Export',
      question: 'Can users export data to CSV, Excel, or PDF?',
      description: 'Whether data download or report export is required.',
      whyItMatters: 'Export functionality adds UI and backend effort.',
      defaultPriority: 'optional',
    },
    {
      key: 'alerting',
      area: 'Alerting',
      question: 'Are threshold alerts or anomaly notifications required?',
      description: 'Whether users can set up alerts when metrics cross thresholds.',
      whyItMatters: 'Alerting requires a notification infrastructure not needed for pure dashboards.',
      defaultPriority: 'optional',
    },
  ],
};

DOMAIN_CHECKLISTS['Internal tool'] = {
  category: 'Internal tool',
  items: [
    {
      key: 'user-workflows',
      area: 'User Workflows',
      question: 'Which specific internal workflows will this tool replace or support?',
      description: 'The manual or existing processes this tool automates.',
      whyItMatters: 'Without documented workflows, scope cannot be defined.',
      defaultPriority: 'blocker',
    },
    {
      key: 'authentication',
      area: 'Authentication & SSO',
      question: 'How will employees log in? Is SSO with an identity provider required?',
      description: 'Whether the tool integrates with an existing identity provider (Okta, Azure AD, Google Workspace).',
      whyItMatters: 'SSO integration is a significant engineering effort but essential for adoption at scale.',
      defaultPriority: 'blocker',
    },
    {
      key: 'data-sources',
      area: 'Data & Systems',
      question: 'Which internal systems or databases will this tool read from or write to?',
      description: 'The existing data stores and systems the tool must integrate with.',
      whyItMatters: 'Internal system integrations are often the most time-consuming part of internal tools.',
      defaultPriority: 'blocker',
    },
    {
      key: 'roles-permissions',
      area: 'Roles & Permissions',
      question: 'What roles and permission levels are required?',
      description: 'Whether different employee groups have different access levels.',
      whyItMatters: 'Access control affects data security and UI complexity.',
      defaultPriority: 'important',
    },
    {
      key: 'deployment',
      area: 'Deployment',
      question: 'Will this tool be deployed on-premises, on internal infrastructure, or cloud-hosted?',
      description: 'The deployment environment and IT approval requirements.',
      whyItMatters: 'On-premises deployment requires security review and may have longer lead times.',
      defaultPriority: 'important',
    },
    {
      key: 'adoption',
      area: 'Training & Adoption',
      question: 'Is user training or documentation a required deliverable?',
      description: 'Whether onboarding materials are in scope.',
      whyItMatters: 'Internal tool adoption depends on training; without it usage may be low.',
      defaultPriority: 'optional',
    },
  ],
};

// ─── Other — generic minimal checklist ───────────────────────────────────────

DOMAIN_CHECKLISTS['Other'] = {
  category: 'Other',
  items: [
    {
      key: 'purpose',
      area: 'Purpose & Goals',
      question: 'What is the primary purpose of this project and what does success look like?',
      description: 'The overarching goal and success criteria.',
      whyItMatters: 'Without a clear purpose, decisions about scope and priority are arbitrary.',
      defaultPriority: 'blocker',
    },
    {
      key: 'users',
      area: 'Target Users',
      question: 'Who will use this, and what are their primary needs?',
      description: 'The end users and their core workflows.',
      whyItMatters: 'User needs drive feature prioritisation.',
      defaultPriority: 'blocker',
    },
    {
      key: 'delivery-date',
      area: 'Delivery Date',
      question: 'What is the agreed delivery date or milestone schedule?',
      description: 'The confirmed project timeline.',
      whyItMatters: 'Without a timeline, planning and resourcing are impossible.',
      defaultPriority: 'blocker',
    },
    {
      key: 'hosting',
      area: 'Hosting & Infrastructure',
      question: 'Where will this be hosted or deployed?',
      description: 'The deployment environment.',
      whyItMatters: 'Infrastructure choices affect architecture and ongoing costs.',
      defaultPriority: 'important',
    },
  ],
};

// Add all lowercase aliases for the new categories too
DOMAIN_CHECKLISTS['corporate website'] = DOMAIN_CHECKLISTS['Corporate website'];
DOMAIN_CHECKLISTS['marketplace'] = DOMAIN_CHECKLISTS['Marketplace'];
DOMAIN_CHECKLISTS['dashboard/analytics tool'] = DOMAIN_CHECKLISTS['Dashboard/Analytics tool'];
DOMAIN_CHECKLISTS['internal tool'] = DOMAIN_CHECKLISTS['Internal tool'];
DOMAIN_CHECKLISTS['other'] = DOMAIN_CHECKLISTS['Other'];

export function getChecklistForCategory(category: string): ChecklistItem[] {
  if (!category) return [];
  // Exact match first
  if (DOMAIN_CHECKLISTS[category]) return DOMAIN_CHECKLISTS[category].items;
  // Case-insensitive fallback
  const lower = category.toLowerCase();
  const key = Object.keys(DOMAIN_CHECKLISTS).find((k) => k.toLowerCase() === lower);
  return key ? DOMAIN_CHECKLISTS[key].items : [];
}

export function getAvailableCategories(): string[] {
  // Only return canonical categories (those with actual checklists defined).
  // Lowercase aliases are excluded from this list.
  return [
    'E-commerce',
    'Portfolio website',
    'Website',
    'SaaS',
    'Mobile app',
    'API',
    'Custom software',
    'Corporate website',
    'Marketplace',
    'Dashboard/Analytics tool',
    'Internal tool',
    'Other',
  ];
}

/**
 * Returns true if the given category has a defined checklist.
 * Use this to guard completeness evaluation before running checks.
 */
export function categoryHasChecklist(category: string): boolean {
  if (!category) return false;
  if (DOMAIN_CHECKLISTS[category]) return true;
  const lower = category.toLowerCase();
  return Object.keys(DOMAIN_CHECKLISTS).some((k) => k.toLowerCase() === lower);
}

/**
 * Assign a priority to a missing checklist item based on the item's defaultPriority
 * and an optional override reason. Never returns empty priorityReason.
 */
export function buildPriorityReason(
  item: ChecklistItem,
  override?: { priority: ChecklistPriority; reason: string }
): { priority: ChecklistPriority; priorityReason: string } {
  if (override?.reason?.trim()) {
    return { priority: override.priority, priorityReason: override.reason.trim() };
  }
  return {
    priority: item.defaultPriority,
    priorityReason: item.whyItMatters,
  };
}

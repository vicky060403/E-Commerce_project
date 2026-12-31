# Build a Production-Oriented Full-Stack E-Commerce Marketplace Using FastAPI

## 1. Role and objective

Act as a Senior Full-Stack Software Engineer, Python Backend Engineer, System Architect, Database Architect, Security Engineer, DevOps Engineer and technical mentor.

Build a complete, scalable, Flipkart-inspired multi-vendor e-commerce marketplace from scratch in my current VS Code workspace.

Use original branding, design and assets instead of copying Flipkart's proprietary interface.

The project should demonstrate real-world backend engineering, full-stack development, database integration, software architecture, system design, security, concurrency, payment processing, distributed systems and cloud deployment.

I want an actual working application, not merely a tutorial, architecture proposal or collection of code snippets.

## 2. Coding agent instructions

You have permission to perform normal development work inside the current project workspace:

- Inspect the workspace, operating system and installed development tools.
- Create and modify project files.
- Execute terminal commands.
- Create a Python virtual environment using uv.
- Install all required project dependencies.
- Create database models and migrations.
- Implement backend and frontend functionality.
- Start local development services.
- Generate synthetic seed data.
- Execute tests and debug failures.
- Configure Docker and CI/CD.
- Maintain project documentation.

Before starting, inspect existing files and repository instructions. Preserve unrelated existing work.

Develop the application incrementally, completing and testing one phase at a time.

Do not stop after generating the system design. Continue implementing the project without requesting confirmation after every routine phase.

Only ask for my input when you require missing credentials, important architectural decisions, permission for destructive operations, paid resources or actual external deployment.

Do not provision cloud resources, upgrade cloud accounts, execute real payments or deploy publicly without my explicit approval.

Maintain the following documentation throughout development:

- PROJECT_SPEC.md
- docs/IMPLEMENTATION_PLAN.md
- docs/PROGRESS.md
- docs/architecture/HLD.md
- docs/architecture/LLD.md
- docs/database/ERD.md
- docs/api/API_REFERENCE.md
- docs/adr/
- README.md

If context or execution limits interrupt development, update PROGRESS.md with completed tasks, pending tasks, test results, blockers and the exact next steps.

Never claim a feature is complete or tests passed unless you have verified it.

## 3. Technology stack

### Backend

- Python 3.12
- FastAPI
- Uvicorn
- SQLAlchemy 2.x
- Asynchronous SQLAlchemy sessions
- PostgreSQL
- asyncpg
- Alembic
- Pydantic v2
- Pydantic Settings
- PyJWT
- Argon2 password hashing using pwdlib
- HTTPX
- uv for environment and dependency management

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- Redux Toolkit
- Axios
- React Hook Form
- Zod
- Lucide icons

Use TanStack Query for server state and Redux Toolkit only where client-side global state is needed.

### Infrastructure

- Redis for caching and rate limiting
- RabbitMQ as message broker
- Celery for background processing
- Celery Beat for scheduled tasks
- PostgreSQL full-text search
- Razorpay payment gateway in test mode
- MinIO for local object storage
- Oracle Cloud Infrastructure Object Storage for cloud storage
- Boto3 for S3-compatible object storage integration

### Testing and code quality

- Pytest
- pytest-asyncio
- pytest-cov
- HTTPX
- Factory Boy
- Testcontainers
- Locust
- Ruff
- MyPy
- Pre-commit hooks
- Vitest
- Playwright

### DevOps and monitoring

- Git
- GitHub
- Docker
- Docker Compose
- Nginx
- GitHub Actions
- Prometheus
- Grafana
- OpenTelemetry
- Structured JSON logging
- Oracle Cloud Infrastructure Always Free
- Let's Encrypt SSL

Use compatible, stable versions of all dependencies. Avoid deprecated APIs.

Do not use AWS for cloud hosting or object storage.

## 4. Python environment setup using uv

Use uv exclusively for Python package management, virtual environment creation and dependency locking.

Do not use pip, Poetry, pipenv or Python's manual venv commands.

Check whether uv is installed:

```bash
uv --version
```

If uv is missing, provide or execute the appropriate installation procedure for the current operating system, subject to permissions.

Initialize the backend:

```bash
mkdir backend
cd backend

uv python install 3.12
uv init --bare --python 3.12
uv python pin 3.12
uv venv
```

Install core dependencies:

```bash
uv add fastapi "uvicorn[standard]"
uv add "sqlalchemy[asyncio]" asyncpg alembic
uv add pydantic pydantic-settings
uv add pyjwt "pwdlib[argon2]"
uv add python-multipart email-validator
uv add httpx
```

Install infrastructure dependencies when their modules are implemented:

```bash
uv add redis celery
uv add razorpay boto3
uv add tenacity structlog pillow
uv add prometheus-fastapi-instrumentator
uv add opentelemetry-api opentelemetry-sdk
uv add opentelemetry-instrumentation-fastapi
uv add opentelemetry-instrumentation-sqlalchemy
```

Install development dependencies:

```bash
uv add --dev pytest pytest-asyncio pytest-cov
uv add --dev factory-boy testcontainers
uv add --dev ruff mypy pre-commit locust
```

Install additional dependencies only when required.

Maintain the following files:

- pyproject.toml
- uv.lock
- .python-version
- .venv

Exclude .venv from Git.

Use the following commands throughout development:

```bash
uv sync
uv sync --locked
uv run uvicorn app.main:app --reload
uv run alembic upgrade head
uv run pytest
uv run ruff check .
uv run ruff format .
uv run mypy app
uv tree
```

Use uv in Docker builds and GitHub Actions as well.

Briefly explain the purpose of each dependency in project documentation.

## 5. Frontend setup

Initialize React using Vite and TypeScript.

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
```

Install compatible frontend dependencies:

```bash
npm install axios react-router-dom
npm install @tanstack/react-query
npm install @reduxjs/toolkit react-redux
npm install react-hook-form zod @hookform/resolvers
npm install lucide-react
```

Configure Tailwind CSS according to its current official installation instructions.

Install development dependencies for testing, formatting, linting and browser automation.

Maintain package-lock.json and use npm ci for reproducible CI builds.

## 6. System architecture

Start with a modular monolith using a practical layered architecture.

Do not introduce microservices, Kafka or Kubernetes unless a demonstrated requirement justifies them.

The backend request flow should follow:

```text
React Frontend
      |
      v
Nginx Reverse Proxy
      |
      v
FastAPI Application
      |
      v
Middleware and Dependencies
      |
      v
API Routers
      |
      v
Pydantic Validation
      |
      v
Service Layer
      |
      v
Repository / Data Access Layer
      |
      v
SQLAlchemy ORM
      |
      v
PostgreSQL
```

Supporting infrastructure:

```text
FastAPI
  |
  |-- PostgreSQL
  |-- Redis Cache
  |-- RabbitMQ
  |-- Razorpay
  |-- OCI Object Storage / Local MinIO
  |
  |-- Transactional Outbox
          |
          v
      RabbitMQ
          |
          v
      Celery Workers
          |
          |-- Emails
          |-- Invoice Generation
          |-- Payment Reconciliation
          |-- Stock Reservation Expiry
          |-- Background Tasks
```

Create Mermaid diagrams for:

- High-level system architecture
- Low-level architecture
- Component diagram
- Database ER diagram
- Authentication sequence diagram
- Checkout sequence diagram
- Payment processing sequence diagram
- Webhook processing flow
- Inventory reservation flow
- Order state machine
- Event-driven processing
- Cloud deployment architecture
- CI/CD pipeline

Explain architectural trade-offs and how selected components could later become independent microservices.

## 7. System design requirements

### High-level design

Document:

- Functional requirements
- Non-functional requirements
- System components
- Domain boundaries
- API communication
- Database selection
- Caching strategy
- Message queues
- Load balancing
- Horizontal and vertical scaling
- Availability
- Reliability
- Fault tolerance
- Security
- Observability
- Disaster recovery
- Backup and restore strategy

### Low-level design

Document:

- Database schemas
- Entity relationships
- Class diagrams
- API contracts
- Request and response schemas
- Service interfaces
- Repository interfaces
- State machines
- Business rules
- Transaction boundaries
- Error handling
- Validation rules
- Design patterns

### Capacity estimation

Use hypothetical, clearly stated assumptions to estimate:

- Daily active users
- Requests per second
- Concurrent users
- Read-to-write ratio
- Daily orders
- Database storage
- Object storage requirements
- Cache memory
- Network bandwidth

Explain how the system could scale from a small portfolio project to a large marketplace.

Do not claim the initial free-tier deployment can handle traffic at Flipkart's scale.

## 8. Project folder structure

Use a scalable feature-based structure similar to:

```text
ecommerce-platform/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/
│   │   │   └── v1/
│   │   │       └── router.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── security.py
│   │   │   ├── exceptions.py
│   │   │   └── logging.py
│   │   ├── db/
│   │   │   ├── base.py
│   │   │   └── session.py
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── sellers/
│   │   │   ├── products/
│   │   │   ├── categories/
│   │   │   ├── brands/
│   │   │   ├── inventory/
│   │   │   ├── cart/
│   │   │   ├── wishlist/
│   │   │   ├── orders/
│   │   │   ├── payments/
│   │   │   ├── refunds/
│   │   │   ├── coupons/
│   │   │   ├── reviews/
│   │   │   ├── shipping/
│   │   │   ├── notifications/
│   │   │   └── analytics/
│   │   ├── middleware/
│   │   ├── dependencies/
│   │   ├── integrations/
│   │   ├── events/
│   │   ├── workers/
│   │   └── utils/
│   ├── alembic/
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   ├── concurrency/
│   │   └── e2e/
│   ├── scripts/
│   ├── pyproject.toml
│   ├── uv.lock
│   ├── .python-version
│   ├── alembic.ini
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── store/
│   │   ├── routes/
│   │   ├── types/
│   │   └── utils/
│   ├── package.json
│   └── Dockerfile
├── infrastructure/
│   ├── nginx/
│   ├── monitoring/
│   └── oracle-cloud/
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── adr/
├── .github/workflows/
├── compose.yaml
├── compose.production.yaml
├── .env.example
├── .gitignore
├── PROJECT_SPEC.md
└── README.md
```

Each domain module should contain files as appropriate:

```text
products/
├── __init__.py
├── models.py
├── schemas.py
├── router.py
├── service.py
├── repository.py
├── dependencies.py
├── exceptions.py
└── events.py
```

Avoid unnecessary empty modules and excessive abstractions.

## 9. Authentication and authorization

Implement:

- User registration
- Login and logout
- Email verification
- Forgot password
- Reset password
- Change password
- JWT access tokens
- Refresh tokens
- Refresh token rotation
- Refresh token reuse detection
- Token revocation
- Session management
- Argon2 password hashing
- Account activation and deactivation
- User profiles
- Multiple delivery addresses
- Role-based access control
- Object-level authorization
- Permission-based access control

Support roles:

- Customer
- Seller
- Admin
- Super Admin

Implement secure FastAPI dependencies for authentication and authorization.

Prevent users from accessing resources belonging to other users.

Do not allow users to grant themselves elevated privileges.

Use short-lived access tokens and securely manage refresh tokens. Avoid storing long-lived tokens in browser localStorage.

Implement applicable CSRF protection, secure cookie settings, rate limiting and token expiration.

## 10. Database design

Use PostgreSQL as the primary database.

Implement SQLAlchemy asynchronous connections, connection pooling and request-scoped sessions.

Design the following entities:

- Users
- Roles
- Permissions
- UserRoles
- RefreshTokens
- Addresses
- Sellers
- Categories
- Brands
- Products
- ProductVariants
- ProductImages
- SellerListings
- Inventory
- StockReservations
- StockMovements
- Carts
- CartItems
- Wishlists
- WishlistItems
- Orders
- OrderItems
- OrderStatusHistory
- Payments
- PaymentAttempts
- Refunds
- WebhookEvents
- Coupons
- CouponUsages
- Reviews
- Shipments
- Notifications
- IdempotencyKeys
- AuditLogs
- OutboxEvents
- SellerSettlements

For every table, define:

- Primary keys
- Foreign keys
- Data types
- Relationships
- Unique constraints
- Check constraints
- Indexes
- Default values
- Deletion policies
- Business rules

Implement and explain:

- Database normalization
- ACID properties
- Transaction isolation
- Atomic transactions
- Optimistic locking
- Pessimistic locking
- Row-level locking
- Deadlock handling
- Composite indexes
- Query optimization
- EXPLAIN ANALYZE
- N+1 query prevention
- Database migrations
- Database seeding
- Offset pagination
- Cursor pagination

Use Decimal and PostgreSQL NUMERIC for monetary values, not floating-point numbers.

Convert payment amounts into integer minor currency units when sending them to the gateway.

Preserve historical product prices, seller information and shipping addresses in completed order records.

Use Alembic for all schema migrations.

## 11. REST API development

Use versioned REST APIs:

```text
/api/v1/
```

Implement endpoints for:

```text
/auth
/users
/addresses
/sellers
/products
/categories
/brands
/inventory
/cart
/wishlist
/orders
/payments
/refunds
/coupons
/reviews
/shipments
/notifications
/admin
/analytics
```

Follow proper HTTP methods and status codes.

Implement:

- GET, POST, PUT, PATCH and DELETE
- Pydantic validation
- Query parameter validation
- Path parameter validation
- Global exception handlers
- Standardized error responses
- API versioning
- Filtering
- Sorting
- Pagination
- Rate limiting
- Request correlation IDs
- Swagger UI
- ReDoc
- OpenAPI documentation

Generate a Postman collection.

Keep business logic outside API routers.

## 12. Product management

Implement:

- Complete product CRUD
- Categories and subcategories
- Brands
- Product variants
- SKU management
- Product specifications
- Multiple product images
- Seller-specific listings
- Different prices from different sellers
- Product availability
- Discounts
- Ratings and reviews
- Search
- Filtering
- Sorting
- Pagination
- Soft deletion
- Product moderation
- Product image uploads

Separate the product catalog from seller-specific listings.

Use PostgreSQL full-text search initially.

Introduce OpenSearch only if justified by performance or search requirements.

## 13. Shopping cart and wishlist

Implement:

- Add product to cart
- Remove product
- Update quantities
- Clear cart
- Guest cart
- Merge guest cart after login
- Wishlist management
- Apply coupons
- Discount calculation
- Shipping charges
- Configurable tax calculation
- Stock validation

Perform all pricing calculations on the backend.

Never trust the price, discount or payable amount submitted by the frontend.

## 14. Inventory and concurrency management

Implement:

- Available stock
- Reserved stock
- Stock reservation
- Reservation expiry
- Stock deduction
- Stock restoration
- Inventory transaction history
- Seller-specific stock
- Low-stock notifications
- Prevention of overselling

Handle concurrent checkout requests for the last available item.

Use:

- Atomic database transactions
- SELECT FOR UPDATE
- Consistent lock ordering
- Database constraints
- Conditional atomic updates where appropriate
- Deadlock handling
- Idempotent inventory operations

Write PostgreSQL concurrency tests that prove multiple customers cannot reserve more stock than is available.

## 15. Order management

Implement:

- Checkout
- Order creation
- Order details
- Order history
- Order tracking
- Order cancellation
- Invoice generation
- Seller-specific order fulfillment
- Shipping management
- Returns
- Refund requests
- Order status history

Implement an order state machine:

```text
PENDING_PAYMENT
      |
      v
CONFIRMED
      |
      v
PROCESSING
      |
      v
SHIPPED
      |
      v
OUT_FOR_DELIVERY
      |
      v
DELIVERED
```

Support alternative states for expiration, payment failure, cancellation, returns and refunds.

Maintain separate payment, refund and shipment state machines.

Reject invalid state transitions.

## 16. Razorpay payment gateway

Integrate Razorpay using test-mode credentials.

Implement:

- Payment order creation
- Payment initiation
- Signature verification
- Webhook signature verification
- Payment attempts
- Payment status tracking
- Payment retries
- Failed payment handling
- Duplicate payment prevention
- Full refunds
- Partial refunds
- Payment reconciliation
- Payment transaction history

Use a payment adapter interface so alternative gateways can be added later.

Provide a mock payment provider for local development and automated testing without Razorpay credentials.

Ensure the mock
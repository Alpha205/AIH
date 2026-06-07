# Praval — Azure Hosting Guide
## Deploy to Azure (Dev & Production)

---

## Architecture on Azure

```
Internet → Azure Front Door (optional)
         → Azure App Service (Frontend - Static Web App)
         → Azure App Service (Backend - Python)
         → Azure Database for PostgreSQL (Flexible Server)
         → Azure Key Vault (Secrets)
         → Azure AD (SSO)
```

---

## Step 1: Create Azure Resources

### 1.1 Resource Group

```bash
az group create --name praval-rg --location centralindia
```

### 1.2 PostgreSQL Database

```bash
# Create PostgreSQL Flexible Server
az postgres flexible-server create \
  --resource-group praval-rg \
  --name praval-db-server \
  --location centralindia \
  --admin-user praval_admin \
  --admin-password 'YourSecurePassword123!' \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --version 15

# Create database
az postgres flexible-server db create \
  --resource-group praval-rg \
  --server-name praval-db-server \
  --database-name praval_db

# Allow Azure services to access
az postgres flexible-server firewall-rule create \
  --resource-group praval-rg \
  --name praval-db-server \
  --rule-name AllowAzureServices \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0
```

### 1.3 Backend App Service

```bash
# Create App Service Plan
az appservice plan create \
  --name praval-plan \
  --resource-group praval-rg \
  --sku B1 \
  --is-linux

# Create Backend Web App
az webapp create \
  --resource-group praval-rg \
  --plan praval-plan \
  --name praval-api \
  --runtime "PYTHON:3.11"
```

### 1.4 Frontend Static Web App (or App Service)

**Option A: Azure Static Web Apps (recommended for React)**

```bash
az staticwebapp create \
  --name praval-frontend \
  --resource-group praval-rg \
  --location centralindia \
  --source https://github.com/your-org/praval \
  --branch main \
  --app-location "/frontend" \
  --output-location "dist"
```

**Option B: Separate App Service**

```bash
az webapp create \
  --resource-group praval-rg \
  --plan praval-plan \
  --name praval-frontend \
  --runtime "NODE:18-lts"
```

---

## Step 2: Configure Backend

### 2.1 Set Environment Variables

```bash
az webapp config appsettings set \
  --resource-group praval-rg \
  --name praval-api \
  --settings \
    SECRET_KEY="your-random-secret-key-min-32-chars" \
    DATABASE_URL="postgresql+asyncpg://praval_admin:YourSecurePassword123!@praval-db-server.postgres.database.azure.com:5432/praval_db" \
    FRONTEND_URL="https://praval-frontend.azurewebsites.net" \
    AI_PROVIDER="gemini" \
    GEMINI_API_KEY="your-gemini-key" \
    SCM_DO_BUILD_DURING_DEPLOYMENT="true"
```

### 2.2 Configure Startup Command

```bash
az webapp config set \
  --resource-group praval-rg \
  --name praval-api \
  --startup-file "gunicorn app.main:app --workers 4 --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000"
```

### 2.3 Deploy Backend

**Option A: ZIP Deploy**
```bash
cd backend
zip -r ../backend.zip . -x "venv/*" "__pycache__/*" "*.db"
az webapp deploy \
  --resource-group praval-rg \
  --name praval-api \
  --src-path ../backend.zip \
  --type zip
```

**Option B: Git Deploy**
```bash
az webapp deployment source config-local-git \
  --resource-group praval-rg \
  --name praval-api

# Add remote and push
git remote add azure <deployment-url-from-above>
git subtree push --prefix backend azure main
```

---

## Step 3: Configure Frontend

### 3.1 Build Frontend

```bash
cd frontend

# Create .env.production
echo "VITE_API_URL=https://praval-api.azurewebsites.net/api/v1" > .env.production

# Build
npm run build
```

### 3.2 Deploy Frontend

**For Static Web App:**
Push to GitHub and it deploys automatically.

**For App Service:**
```bash
cd frontend/dist
zip -r ../../frontend.zip .
az webapp deploy \
  --resource-group praval-rg \
  --name praval-frontend \
  --src-path ../../frontend.zip \
  --type zip
```

---

## Step 4: Update Azure AD App Registration

### 4.1 Add Redirect URIs

Go to Azure Portal → App registrations → "Praval Appraisal Hub" → Authentication:

Add these redirect URIs:
- `http://localhost:5173/login` (dev)
- `https://praval-frontend.azurewebsites.net/login` (production)
- `https://your-custom-domain.com/login` (if using custom domain)

### 4.2 Update Frontend API URL

The redirect URI in the SSO flow must match EXACTLY what's registered. The backend handles this automatically since it uses the `redirect_uri` from the frontend request.

---

## Step 5: Configure Database

### 5.1 Create Tables

SSH into the backend or run:
```bash
az webapp ssh --resource-group praval-rg --name praval-api
# Inside SSH:
python -c "
import asyncio
from app.core.database import engine, Base
async def init():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
asyncio.run(init())
print('Tables created')
"
```

### 5.2 Seed Initial Admin

```bash
python -c "
import asyncio
from app.core.database import AsyncSessionLocal
from app.models.employee import Employee, Role
from app.core.security import get_password_hash
import uuid

async def seed_admin():
    async with AsyncSessionLocal() as db:
        admin = Employee(
            id=str(uuid.uuid4()),
            email='admin@pravaltech.com',
            full_name='Admin',
            department='IT',
            designation='System Admin',
            role=Role.ADMIN,
            hashed_password=get_password_hash('YourAdminPassword'),
            is_active=True,
        )
        db.add(admin)
        await db.commit()
        print('Admin created')
asyncio.run(seed_admin())
"
```

---

## Step 6: Custom Domain (Optional)

### 6.1 Add Custom Domain

```bash
az webapp config hostname add \
  --resource-group praval-rg \
  --webapp-name praval-frontend \
  --hostname praval.pravaltech.com
```

### 6.2 SSL Certificate

```bash
az webapp config ssl bind \
  --resource-group praval-rg \
  --name praval-frontend \
  --certificate-thumbprint <thumbprint> \
  --ssl-type SNI
```

Or use Azure Managed Certificate (free):
Portal → App Service → Custom domains → Add binding → Create App Service Managed Certificate

---

## Step 7: Access Your App

| Environment | Frontend URL | Backend URL |
|-------------|-------------|-------------|
| Development | http://localhost:5173 | http://localhost:8000 |
| Production | https://praval-frontend.azurewebsites.net | https://praval-api.azurewebsites.net |
| Custom Domain | https://praval.pravaltech.com | https://api.praval.pravaltech.com |

---

## Dev vs Prod Differences

| Setting | Dev | Prod |
|---------|-----|------|
| Database | SQLite file | PostgreSQL on Azure |
| Frontend URL | http://localhost:5173 | https://praval-frontend.azurewebsites.net |
| Backend URL | http://localhost:8000 | https://praval-api.azurewebsites.net |
| SECRET_KEY | "change-me-in-production" | Random 32+ char string |
| Debug | true | false |
| HTTPS | No | Yes (auto by Azure) |
| SSO Redirect | http://localhost:5173/login | https://your-domain.com/login |

---

## Troubleshooting

### "SSO not configured" error
- Ensure Azure AD extension is configured in the Extensions page
- Verify tenant_id, client_id, client_secret are correct
- Check that redirect URI in Azure Portal matches exactly

### Database connection issues
- Ensure firewall allows Azure services
- Check connection string format: `postgresql+asyncpg://user:pass@host:5432/db`
- SSL mode may be needed: add `?ssl=require` to connection string

### CORS errors
- Backend `FRONTEND_URL` must match the frontend's actual URL
- No trailing slash in the URL
- For multiple origins, edit `main.py` directly

### 502 Bad Gateway on backend
- Check startup command is correct
- View logs: `az webapp log tail --resource-group praval-rg --name praval-api`
- Ensure all dependencies are in requirements.txt

### SSO redirect loop
- Ensure redirect URI in Azure Portal matches EXACTLY (including https vs http)
- Check that the app registration's "Supported account types" includes your users
- Verify admin consent was granted for API permissions

---

## Cost Estimate (Azure)

| Resource | SKU | Monthly Cost (approx) |
|----------|-----|----------------------|
| App Service Plan (B1) | 1 core, 1.75 GB | ~$13/month |
| PostgreSQL Flexible (Burstable B1ms) | 1 vCore, 2 GB | ~$15/month |
| Static Web App (Free tier) | — | $0 |
| Azure AD | Free tier | $0 |
| **Total** | | **~$28/month** |

For production with more users, upgrade to B2/S1 tiers (~$50-80/month total).

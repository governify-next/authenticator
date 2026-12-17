import { oasTelemetry } from '@oas-tools/oas-telemetry';
import app from './app.js';
import { getLogger } from './utils/logger.js';
import { bootEnv } from './config/bootConfig.js';
import { connectMongo } from './db/mongo.js';
import User from './models/user.model.js';
import {
    createDefaultSuperAdminUser,
    createDefaultServiceClients,
} from './services/bootstrap.service.js';
import { fetchServiceToken } from './utils/serviceAuthentication.js';

app.use(oasTelemetry());

const logger = getLogger().setTag('server.ts');
const PORT = bootEnv.PORT;

connectMongo()
    .then(async () => {
        await User.init();
        await createDefaultSuperAdminUser();
        await createDefaultServiceClients();
        await fetchServiceToken().catch((err) => {
            logger.error('Failed to initialize service token', err);
        });

        app.listen(PORT, () => {
            logger.log(`Server running on http://localhost:${PORT}`);
            logger.log(`Docs available at http://localhost:${PORT}/api-docs`);
        });
    })
    .catch((err) => {
        logger.error('Failed to connect to MongoDB', err);
    });

import { z } from 'zod';
import { defineApiRoute } from '../../../lib/handler';
import { badRequest } from '../../../lib/errors';
import { linkSchema } from '../../../lib/schemas';

const schema = linkSchema().extend({ domains: z.array(z.string().trim().min(1)) });

export default defineApiRoute({ write: true, body: schema }, async ({ db, body }) => {
  const added = await db.links.add(body);
  if (!added) {
    throw badRequest('No valid domains found to associate with the link');
  }
  return { added };
});

/**
 * Creates an admin account. Admins have no public sign-up, so this is the only way to make one.
 *
 *   npm run admin:create -- admin@example.com
 *
 * The password is typed at a hidden prompt, or read from ADMIN_PASSWORD for non-interactive use.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';

import { PrismaClient } from '../generated/prisma/client';

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const prompt = createInterface({
      input: stdin,
      output: stdout,
      terminal: true,
    });
    // readline echoes typed characters through this method; silencing it hides the password.
    const echo = prompt as unknown as {
      _writeToOutput: (text: string) => void;
    };
    stdout.write(question);
    echo._writeToOutput = () => undefined;
    prompt.question('', (answer) => {
      stdout.write('\n');
      prompt.close();
      resolve(answer);
    });
  });
}

async function readPassword(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  if (!stdin.isTTY) {
    throw new Error('Set ADMIN_PASSWORD when not running in a terminal.');
  }
  const password = await askHidden('Password: ');
  const confirmation = await askHidden('Confirm password: ');
  if (password !== confirmation) throw new Error('The passwords do not match.');
  return password;
}

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new Error('Usage: npm run admin:create -- <email>');
  }

  const password = await readPassword();
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `Use between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters for an admin password.`,
    );
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { role: true },
    });
    if (existing) {
      // Turning a client or professional into an admin would mix their data with admin access.
      throw new Error(
        existing.role === 'ADMIN'
          ? `${email} is already an admin.`
          : `${email} already has a ${existing.role.toLowerCase()} account. Use a different email.`,
      );
    }

    const now = new Date();
    await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(password),
        role: 'ADMIN',
        emailVerifiedAt: now,
        termsAcceptedAt: now,
      },
    });
    console.log(
      `Admin account created for ${email}. Sign in at /admin/sign-in.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

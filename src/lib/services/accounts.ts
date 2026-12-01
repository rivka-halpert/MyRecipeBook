import type { Viewer } from "@/lib/domain/types";
import { UserFacingError, type RecipeRepository, type UserRecord } from "@/lib/data/repository";
import {
  allowAttempt,
  checkAdminCode,
  clearFailures,
  currentAdminHash,
  hashPassword,
  newSessionToken,
  normalizeEmail,
  recordFailure,
  sha256,
  verifyPassword,
} from "@/lib/auth/crypto";

export const SESSION_DAYS = 180;

export function toViewer(u: UserRecord): Viewer {
  const adminHash = currentAdminHash();
  return { userId: u.id, name: u.name, email: u.email, isAdmin: adminHash !== null && u.adminCodeHash === adminHash };
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  signupCode?: string;
}

/** Accounts: registration, login, sessions and the admin code. No cookies here – see lib/auth/session.ts. */
export class AccountService {
  constructor(private repo: RecipeRepository) {}

  /** Optional SIGNUP_CODE: when set, only people who have it can open an account. */
  static signupCodeRequired(): boolean {
    return Boolean(process.env.SIGNUP_CODE);
  }

  async register(input: RegisterInput): Promise<UserRecord> {
    const required = process.env.SIGNUP_CODE;
    if (required && (input.signupCode ?? "").trim() !== required) {
      throw new UserFacingError("קוד ההרשמה שגוי. אפשר לבקש אותו ממי ששלח לך את הקישור");
    }
    const user = await this.repo.createUser({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: await hashPassword(input.password),
    });
    // The very first account inherits the recipes created before accounts existed.
    if ((await this.repo.countUsers()) === 1) await this.repo.claimUnownedRecipes(user.id);
    return user;
  }

  async login(email: string, password: string): Promise<UserRecord> {
    const key = `login:${normalizeEmail(email)}`;
    if (!allowAttempt(key)) throw new UserFacingError("יותר מדי ניסיונות. נסו שוב בעוד רבע שעה");
    const user = await this.repo.findUserByEmail(normalizeEmail(email));
    // Same message for unknown email and wrong password, so accounts can't be probed.
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      recordFailure(key);
      throw new UserFacingError("האימייל או הסיסמה שגויים");
    }
    clearFailures(key);
    return user;
  }

  /** Returns the token to put in the cookie; only its hash is stored. */
  async startSession(userId: string): Promise<string> {
    const token = newSessionToken();
    const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
    await this.repo.createSession(sha256(token), userId, expires);
    return token;
  }

  async viewerForToken(token: string | undefined): Promise<Viewer | null> {
    if (!token) return null;
    const user = await this.repo.getSessionUser(sha256(token));
    return user ? toViewer(user) : null;
  }

  async endSession(token: string | undefined): Promise<void> {
    if (token) await this.repo.deleteSession(sha256(token));
  }

  async activateAdmin(userId: string, code: string): Promise<void> {
    const hash = currentAdminHash();
    if (!hash) throw new UserFacingError("לא הוגדר קוד מנהל בשרת (ADMIN_CODE)");
    const key = `admin:${userId}`;
    if (!allowAttempt(key, 5)) throw new UserFacingError("יותר מדי ניסיונות. נסו שוב בעוד רבע שעה");
    if (!checkAdminCode(code)) {
      recordFailure(key);
      throw new UserFacingError("קוד המנהל שגוי");
    }
    clearFailures(key);
    await this.repo.setUserAdminCodeHash(userId, hash);
  }

  async deactivateAdmin(userId: string): Promise<void> {
    await this.repo.setUserAdminCodeHash(userId, null);
  }
}

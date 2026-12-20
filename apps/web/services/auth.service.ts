// apps/web/services/auth.service.ts
import api from '@/lib/axios';
import { User, AuthResponse, GenericApiResponse } from '../types/auth';
import { BACKEND_URL } from '../../../packages/config/src/public';

export const AuthService = {
  /**
   * Registers a new account footprint. Does not log user in automatically 
   * to satisfy strict secure verification flow.
   */
  async register(data: Record<string, any>): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/register', data);
      return response.data;
    } catch (error: any) {
      console.error('AuthService register error:', error);
      throw error?.response?.data || new Error('Registration failed across server layers.');
    }
  },

  /**
   * Performs the operation so that user can ask for new otp share
   */
  async resendVerificationOtp(email : string){
    try {
        await api.post("/api/auth/resend-verification" , {email})
    } catch (error : any) {
        console.error('AuthService resend verification mail error' , error);
        throw error?.response?.data?.error || new Error("Otp resend logic failed in backend")
    }
  },
  /**
   * Performs standard authentication. Resolves access tokens safely.
   */
  async login(data: Record<string, any>): Promise<AuthResponse> {
    try {
      const response = await api.post('/api/auth/login', data);
      return response.data;
    } catch (error: any) {
      console.error('AuthService login error:', error);
      throw error?.response?.data || new Error('Authentication parameters rejected.') as any;
    }
  },

  /**
   * Invalidates remote sessions and triggers server cookie removal sweeps.
   */
  async logout(): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/logout');
      return response.data;
    } catch (error: any) {
      console.error('AuthService logout error:', error);
      throw error?.response?.data || new Error('Session termination rejected.');
    }
  },
  /**
   * Invalidates remote sessions and triggers server cookie removal sweeps.
   */
  async logoutAll(): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/logout-all');
      return response.data;
    } catch (error: any) {
      console.error('AuthService logout error:', error);
      throw error?.response?.data || new Error('Session termination rejected.');
    }
  },

  /**
   * Generates a generic payload notification request for password modifications.
   * Returns a generic success response to prevent account enumeration.
   */
  async forgotPassword(email: string): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/forgot-pass', { email });
      return response.data;
    } catch (error: any) {
      // The API already answers the same way whether or not the email exists, so an error here is a
      // real failure (rate limit, server or network problem) and must be shown, not hidden.
      const data = error?.response?.data;
      const status = error?.response?.status;
      const message =
        status === 429
          ? data?.message || 'Too many requests. Please wait a few minutes and try again.'
          : !error?.response
            ? 'Cannot reach the server. Check your connection and try again.'
            : data?.message || data?.error || 'Could not send the reset link. Please try again.';
      throw new Error(message);
    }
  },

  /**
   * Uses validation verification tokens to finalize credentials overrides.
   */
  async resetPassword(data: Record<string, any>): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/reset-pass', data);
      return response.data;
    } catch (error: any) {
      console.error('AuthService resetPassword error:', error);
      throw error?.response?.data || new Error('Token expired or credential verification parameters invalid.');
    }
  },

  /**
   * Confirms email ownership tokens during user boarding lifecycle steps.
   */
  async verifyEmail(token: string, email?: string): Promise<GenericApiResponse> {
    try {
      const response = await api.post('/api/auth/verify-email', { token, email });
      return response.data;
    } catch (error: any) {
      console.error('AuthService verifyEmail error:', error);
      throw error?.response?.data || new Error('Activation token expired or signature failed verification checks.');
    }
  },

  /**
   * Queries active session profiles utilizing background token verification parameters.
   */
  async me(): Promise<AuthResponse> {
    try {
      // /session answers 200 with user=null for visitors (no console noise) and silently renews
      // an expired access token from the refresh cookie, so returning customers stay signed in.
      const response = await api.get('/api/auth/session');
      return response.data;
    } catch (error: any) {
      throw error?.response?.data || new Error('Active authorization trace unverified.');
    }
  },
  
  async updatePassword(payload : {currentPassword : string, password : string}){
    try {
      const response = await api.put("/api/auth/account/cred/update" , {currentPassword : payload.currentPassword, password : payload.password})

      return response
    } catch (error : any) {
      throw error?.response?.data || new Error('Active authorization trace unverified.');
    }
  }
};
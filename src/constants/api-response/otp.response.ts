export enum OTP_SUCCESS {
  GENERATE_OTP = 'OTP has been sent to your email.',
  VERIFIED_OTP = 'OTP has been verified successfully.',
}

export enum OTP_ERROR {
  OTP_NOT_VERIFIED = 'OTP verification failed. Please check your OTP and try again.',
  OTP_EXPIRED = 'This OTP has expired. Please request a new OTP.',
}

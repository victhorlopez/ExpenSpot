import { AppError, type ErrorParams } from '../../shared/domain/appError';

/** Every problem a user of FitSpot can run into, with its English text; `{name}` marks a value to fill in. */
export const ERROR_TEXT = {
  routineEmpty: 'Add at least one workout',
  workoutNameRequired: 'Every workout needs a name',
  weightInvalid: 'Enter a weight between 20 and 300 kg',
  bodyFatInvalid: 'Enter a body fat between 0 and 80%',
  heightInvalid: 'Enter a height between 80 and 250 cm',
  birthDateInvalid: 'Enter a date of birth for an age between 18 and 100',
  kcalInvalid: 'Enter calories between 500 and 10000',
  percentInvalid: 'Enter a percentage between 0 and 50',
  foodNameRequired: 'Enter the name of the food',
  macrosInvalid: 'Enter protein, fat and carbs in grams, 0 or more',
  macrosOver100: '100 g of a food cannot have more than 100 g of protein, fat and carbs together',
  amountInvalid: 'Enter an amount between 0 and 10000',
  presetNameRequired: 'Enter the name of the preset',
  presetEmpty: 'Add at least one food first',
  weighInFile: 'This is not a weight file from Zepp Life. In its export, choose the CSV file in the BODY folder.',
  zeppNotSetUp: 'Zepp Life is not set up. Add ZEPP_USER_ID and ZEPP_APP_TOKEN to the script properties of your relay (see the README).',
  zeppToken: 'Zepp Life no longer accepts the token. Copy a new one into ZEPP_APP_TOKEN in the script properties of your relay (see the README).',
  zeppFailed: 'Zepp Life did not answer as expected ({status}): {reason}',
  zeppRelayDenied:
    'Google refused to run the relay. It only works for the Google account that set it up; if that is you, sign out and in again.',
  zeppRelayFailed: 'Zepp Life relay failed: {reason}',
};

export type ErrorCode = keyof typeof ERROR_TEXT;

export class FitError extends AppError {
  constructor(
    override readonly code: ErrorCode,
    params?: ErrorParams,
  ) {
    super(code, ERROR_TEXT[code], params);
  }
}

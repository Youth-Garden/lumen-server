import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const MarketingEx = {
  NotFound: {
    code: 'MARKETING_NOT_FOUND',
    message: 'Marketing item not found',
    httpStatus: 404,
  },
  InvalidState: {
    code: 'MARKETING_INVALID_STATE',
    message: 'This action is not allowed in the current state',
    httpStatus: 409,
  },
  CampaignNotEmpty: {
    code: 'MARKETING_CAMPAIGN_NOT_EMPTY',
    message: 'Cannot delete a campaign that still has banners or broadcasts',
    httpStatus: 409,
  },
} satisfies ExceptionMap;

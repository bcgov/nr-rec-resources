import { check } from 'k6';
import { Rate } from 'k6/metrics';
export const errorRate = new Rate('errors');

// `expected` can be a single status code (200) or a list ([200, 201]).
const checkStatus = (response, checkName, expected = 200) => {
  const allowed = Array.isArray(expected) ? expected : [expected];
  const success = check(response, {
    [checkName]: (r) => {
      if (allowed.includes(r.status)) {
        return true;
      }
      console.error(checkName + ' failed. Incorrect response code.' + r.status);
      return false;
    },
  });
  errorRate.add(!success, { tag1: checkName });
  return success;
};

export default checkStatus;

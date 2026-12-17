import { Avatar } from '@/components/avatar/Avatar';
import { IconButton } from '@/components/IconButton';
import { useAuthContext } from '@/contexts/AuthContext';
import { Header as BCGovHeader } from '@bcgov/design-system-react-components';
import { faBars } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { EnvironmentBanner } from '@shared/components/environment-banner';
import '@shared/components/environment-banner/EnvironmentBanner.scss';
import { forwardRef, KeyboardEvent, MouseEvent } from 'react';
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownToggle,
  Image,
  Stack,
} from 'react-bootstrap';
import { externalLinks, menuLinks } from '@/constants/menu-options';
import './Header.scss';
import { faArrowUpRightFromSquare } from '@fortawesome/pro-regular-svg-icons';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { useNavigate } from '@tanstack/react-router';
import { useAuthorizations } from '@/hooks/useAuthorizations';

/**
 * A custom menu toggle component for the header dropdown.
 */
const HeaderMenuToggle = forwardRef<
  HTMLDivElement,
  {
    onClick: (event: MouseEvent | KeyboardEvent) => void;
    className?: string;
    name: string;
  }
>((props, ref) => (
  <div
    ref={ref}
    data-testid="menu-toggle"
    tabIndex={0}
    onClick={(event) => {
      event.preventDefault();
      props.onClick(event);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        props.onClick(event);
      }
    }}
  >
    <IconButton
      className={'d-lg-none d-sm-block header__menu-button'}
      icon={<FontAwesomeIcon icon={faBars} />}
      aria-label="Menu toggle"
    />

    <Avatar
      name={props.name}
      size={50}
      tooltip={false}
      className="d-none d-lg-flex header__avatar"
    />
  </div>
));

/**
 * Renders the HeaderMenuToggle with the user's full name.
 */
const renderMenuToggle = (fullName: string) =>
  forwardRef<
    HTMLDivElement,
    {
      onClick: (event: MouseEvent | KeyboardEvent) => void;
      className?: string;
    }
  >((props, ref) => <HeaderMenuToggle {...props} ref={ref} name={fullName} />);

/**
 * The Header component renders the top-level header with a welcome message and a dropdown menu.
 *
 * @remarks
 * If a user is present, a welcome message is displayed on desktop, while the user's display name is shown in the
 * dropdown on mobile.
 */
export const Header = () => {
  const navigate = useNavigate();
  const { user, authService } = useAuthContext();
  const { isSuperAdmin } = useAuthorizations();
  const fullName = authService.getUserFullName();
  const visibleMenuLinks = menuLinks.filter(
    (link) => !link.superAdminOnly || isSuperAdmin,
  );

  return (
    <div className={`header main`}>
      <BCGovHeader
        title={'RecSpace'}
        titleElement="h3"
        logoImage={
          <>
            <Image
              src="/images/rst-mobile.svg"
              alt="Recreation Sites and Trails BC logo"
              className="d-lg-none d-sm-block header__logo header__logo--mobile"
            />

            <Image
              src="/images/RST_nav_logo.svg"
              alt="Recreation Sites and Trails BC logo"
              className="d-none d-lg-block header__logo"
            />
          </>
        }
      >
        <EnvironmentBanner />
        <div>
          <Stack
            direction={'horizontal'}
            gap={3}
            className={`d-flex justify-content-end align-items-center`}
          >
            {user && (
              <>
                <div className="d-none d-lg-block fw-bold">{fullName}</div>

                <Dropdown>
                  <DropdownToggle
                    as={renderMenuToggle(fullName)} // use the renderMenuToggle function
                    id="dropdown-basic"
                  />
                  <DropdownMenu>
                    {user && (
                      // Only show in mobile view (md and lower)
                      <DropdownItem disabled className="d-md-none">
                        Signed in as {user?.idir_username}
                      </DropdownItem>
                    )}
                    <div className="d-md-none">
                      {visibleMenuLinks.map((link) => {
                        return (
                          <DropdownItem
                            className="dropdown-menu-item"
                            key={link.text}
                            onClick={() => {
                              navigate({
                                to: link.url,
                                search: link.getSearch?.(),
                              });
                            }}
                          >
                            {link.text}
                          </DropdownItem>
                        );
                      })}
                    </div>
                    <div className="d-md-none">
                      {externalLinks.map((link) => {
                        return (
                          <DropdownItem
                            key={link.text}
                            className="dropdown-menu-item new-tab"
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {link.text}{' '}
                            <FontAwesomeIcon
                              icon={faArrowUpRightFromSquare as IconProp}
                            />
                          </DropdownItem>
                        );
                      })}
                    </div>
                    <DropdownItem
                      className="dropdown-item-logout"
                      onClick={() => authService.logout()}
                    >
                      Logout
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </>
            )}
          </Stack>
        </div>
      </BCGovHeader>
    </div>
  );
};

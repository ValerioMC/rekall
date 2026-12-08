//! Who the developer is: the background sessions read so that what they explain to that person
//! fits what they already know and what they are learning.

mod model;
mod service;
mod view;

pub use model::developer_profile_change::DeveloperProfileChange;
pub use service::developer_profile_service::DeveloperProfileService;
pub use view::developer_profile_view::DeveloperProfileView;

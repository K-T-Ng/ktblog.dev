package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class UserBannedException :
    ApiException(HttpStatus.FORBIDDEN, "You can't comment on this site.", code = ProblemCode.USER_BANNED)

import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const response = NextResponse.json({ success: true })
    const forwardedProto = req.headers.get('x-forwarded-proto')
    const isHttps = req.nextUrl.protocol === 'https:' || forwardedProto === 'https'

    // Clear cookie by setting maxAge to 0
    response.cookies.set('token', '', {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })

    return response
  } catch (error) {
    console.error('Logout error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
